import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import type {
  AuthResponse,
  AuthenticatedUser,
  PasswordResetChannel,
  RegisterInput,
} from '@asn/types';
import { normalizeBrazilianMobile } from '../messaging/phone';
import { TextMessageSender } from '../messaging/text-message-sender';
import { passwordResetCodeSms } from '../messaging/templates';
import { PasswordResetCodeService, RESET_CODE_TTL_MINUTES } from './password-reset-code.service';
import type { EnvConfig } from '../../config/env.validation';
import { UsersRepository, type UserRecord } from '../users/users.repository';
import { EmailSender } from '../email/email-sender';
import {
  emailVerificationEmail,
  passwordChangedEmail,
  passwordResetEmail,
} from '../email/templates';
import type { JwtPayload } from './jwt-payload';
import { LoginLockout } from './login-lockout';
import type { GoogleProfile } from './strategies/google.strategy';

const PASSWORD_RESET_EXPIRES_IN = '30m';
const EMAIL_VERIFICATION_EXPIRES_IN = '24h';

const BCRYPT_ROUNDS = 12;

// Hash bcrypt fixo, de uma senha qualquer que nunca é usada de verdade —
// existe só para `login` comparar contra algo de custo equivalente quando
// o e-mail não existe (ver comentário em `login`). Gerado uma vez com
// `bcrypt.hash('dummy-password-for-timing-normalization', 12)`.
const DUMMY_PASSWORD_HASH = '$2b$12$mlAqiITfTjOmj3s8Bd2J6.q1obuD5KVPpFcNW4XuobXuS6QJBaV2S';

export interface LoginInput {
  email: string;
  password: string;
}

/**
 * Emite/renova o par de tokens (access 15min + refresh 30 dias, ambos
 * assinados com o mesmo `JWT_SECRET`, diferenciados só pelo claim `type`).
 * Sem estado no servidor no v1 — não há tabela de refresh tokens;
 * logout é responsabilidade do Next.js (limpar os cookies). A única
 * revogação que existe é por troca de senha: o refresh token carrega
 * `pwv` (mesmo mecanismo do link de redefinição), então redefinir a senha
 * derruba toda sessão aberta em outro aparelho no próximo refresh (no
 * máximo os 15min de vida do access token que já estava emitido).
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<EnvConfig, true>,
    private readonly emailSender: EmailSender,
    private readonly textMessageSender: TextMessageSender,
    private readonly resetCodes: PasswordResetCodeService,
    private readonly loginLockout: LoginLockout,
  ) {}

  async register(input: RegisterInput): Promise<AuthResponse> {
    const phone = normalizeBrazilianMobile(input.phone);
    if (!phone) {
      throw new BadRequestException({
        errorCode: 'INVALID_PHONE',
        message: 'Informe um celular válido com DDD, ex: (11) 99888-7766.',
      });
    }
    const existing = await this.usersRepository.findByEmail(input.email);
    if (existing) {
      throw new ConflictException({
        errorCode: 'EMAIL_TAKEN',
        message: 'Este e-mail já está cadastrado. Entre na sua conta ou recupere a senha.',
      });
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    // A checagem acima (`findByEmail`) e o `create` não são atômicos — duas
    // requisições concorrentes com o mesmo e-mail podem ambas passar por
    // "não existe" antes de qualquer uma commitar. Sem problema: a trava de
    // unicidade agora é a própria transação do Firestore em
    // `UsersRepository.create` (coleção `userEmails`), que já devolve 409
    // (`ConflictException`) direto — não precisa de um catch aqui, como
    // precisava do `P2002` do Postgres.
    const user = await this.usersRepository.create({
      name: `${input.firstName.trim()} ${input.lastName.trim()}`,
      email: input.email,
      passwordHash,
      phone,
      marketingOptIn: input.marketingOptIn === true,
      address: input.address,
    });
    // Fire-and-forget: uma falha de envio (provedor fora do ar, chave
    // ainda não configurada) não pode impedir o cadastro em si — o
    // usuário sempre pode pedir reenvio depois (`requestEmailVerification`).
    this.sendVerificationEmail(user).catch((error) =>
      this.logger.error(`Falha ao enviar e-mail de verificação para "${user.email}": ${error}`),
    );
    return this.issueTokenPair(user);
  }

  async login(input: LoginInput): Promise<AuthResponse> {
    if (this.loginLockout.isLocked(input.email)) {
      throw new HttpException(
        {
          errorCode: 'LOGIN_LOCKED',
          message:
            'Por segurança, o acesso a esta conta foi pausado por 15 minutos após várias tentativas sem sucesso. Aguarde ou redefina sua senha.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const user = await this.usersRepository.findByEmail(input.email);
    // Roda `bcrypt.compare` mesmo quando o usuário não existe (contra um
    // hash fixo qualquer, `DUMMY_PASSWORD_HASH`) — sem isso, "e-mail não
    // cadastrado" responde quase instantaneamente enquanto "e-mail existe,
    // senha errada" leva o tempo cheio do bcrypt (propositalmente lento),
    // um side-channel de timing que reintroduz exatamente o que a mensagem
    // de erro idêntica abaixo tenta evitar: usar o login como oráculo para
    // descobrir e-mails cadastrados. Verificado ao vivo (curl com chamadas
    // espaçadas): ~500-600ms nos dois casos, sem diferença perceptível.
    const passwordMatches = await bcrypt.compare(
      input.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!user || !passwordMatches) {
      this.loginLockout.recordFailure(input.email);
      throw new UnauthorizedException({
        errorCode: 'INVALID_CREDENTIALS',
        message: 'E-mail ou senha incorretos.',
      });
    }
    this.loginLockout.clear(input.email);
    return this.issueTokenPair(user);
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    const payload = await this.verifyToken(refreshToken);
    if (payload.type !== 'refresh') {
      throw new UnauthorizedException({
        errorCode: 'INVALID_REFRESH_TOKEN',
        message: 'Sessão expirada, faça login novamente.',
      });
    }
    const user = await this.usersRepository.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException({
        errorCode: 'USER_NOT_FOUND',
        message: 'Sessão expirada, faça login novamente.',
      });
    }
    // Senha trocada depois que esta sessão começou (ver comentário da
    // classe). Conta só-OAuth não tem `passwordHash`: os dois lados ficam
    // `undefined` e a comparação passa.
    if (payload.pwv !== passwordVersionOf(user)) {
      throw new UnauthorizedException({
        errorCode: 'SESSION_REVOKED',
        message: 'Sua senha foi alterada. Faça login novamente.',
      });
    }
    return this.issueTokenPair(user);
  }

  /**
   * `GoogleAuthGuard`/`GoogleStrategy` já validaram a conta do Google de
   * verdade antes disto rodar — aqui é só resolver pra qual `User` local
   * esse `googleId` corresponde. Três casos: (1) já logou com Google antes
   * — acha direto pelo `googleId`; (2) primeira vez, mas já existe conta
   * com senha no mesmo e-mail — associa o `googleId` a ela em vez de criar
   * duplicata; (3) primeira vez de verdade — cria conta nova, sem senha
   * (`passwordHash` fica `null`, mesmo formato de "conta só-OAuth" que
   * `login`/`requestPasswordReset` já tratam em outros pontos deste
   * arquivo).
   */
  async loginWithGoogle(profile: GoogleProfile): Promise<AuthResponse> {
    let user = await this.usersRepository.findByGoogleId(profile.googleId);
    if (!user) {
      const existingByEmail = await this.usersRepository.findByEmail(profile.email);
      user = existingByEmail
        ? await this.usersRepository.linkGoogleAccount(existingByEmail.id, profile.googleId)
        : await this.usersRepository.createFromGoogle({
            name: profile.name,
            email: profile.email,
            googleId: profile.googleId,
            avatarUrl: profile.avatarUrl,
          });
    }
    return this.issueTokenPair(user);
  }

  /**
   * Sempre resolve em sucesso (nunca revela se o e-mail existe — mesma
   * defesa contra enumeração de `login`, só que sem o custo de timing
   * ali: aqui não há comparação de senha nenhuma para vazar por tempo).
   * Sem usuário com esse e-mail, é um no-op silencioso. O mesmo vale para
   * SMS pedido por conta sem celular ou que estourou o teto de SMS/hora.
   */
  async requestPasswordReset(
    email: string,
    channel: PasswordResetChannel = 'email',
  ): Promise<void> {
    const user = await this.usersRepository.findByEmail(email);
    // `!user.passwordHash` = conta só-OAuth (googleId/appleId, sem senha
    // própria pra redefinir) — tratado como "não encontrado" pelo mesmo
    // motivo de não revelar a existência do e-mail: não faz sentido
    // devolver 204 só pra depois o link falhar com uma mensagem diferente.
    if (!user || !user.passwordHash) return;

    if (channel === 'sms') {
      if (!user.phone) return;
      const code = await this.resetCodes.issue(user.id);
      if (!code) return;
      await this.textMessageSender.send({
        to: user.phone,
        body: passwordResetCodeSms(code, RESET_CODE_TTL_MINUTES),
      });
      return;
    }

    const token = await this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        type: 'password_reset',
        pwv: computePasswordVersion(user.passwordHash),
      } satisfies JwtPayload,
      { expiresIn: PASSWORD_RESET_EXPIRES_IN },
    );
    const resetUrl = `${this.config.get('WEB_APP_URL', { infer: true })}/redefinir-senha?token=${token}`;
    const { subject, html } = passwordResetEmail(resetUrl);
    await this.emailSender.send({ to: user.email, subject, html });
  }

  /** Sucesso = sessão nova (login automático), mesma UX de acabar de logar. */
  async resetPassword(token: string, newPassword: string): Promise<AuthResponse> {
    const payload = await this.verifyToken(token);
    const user = await this.usersRepository.findById(payload.sub);
    // `pwv` comparado contra o hash ATUAL: se a senha já foi redefinida
    // desde que este link foi emitido, `computePasswordVersion` não bate
    // mais — o link se invalida sozinho depois do primeiro uso real, sem
    // precisar de uma tabela de tokens marcados como usados.
    if (
      payload.type !== 'password_reset' ||
      !user ||
      !user.passwordHash ||
      payload.pwv !== computePasswordVersion(user.passwordHash)
    ) {
      throw new UnauthorizedException({
        errorCode: 'INVALID_RESET_TOKEN',
        message: 'Este link de redefinição é inválido ou já expirou.',
      });
    }
    return this.applyNewPassword(user, newPassword);
  }

  /**
   * Variante por SMS de `resetPassword`: e-mail + código de 6 dígitos. Erro
   * sempre genérico (conta inexistente, sem celular, código errado,
   * expirado ou esgotado respondem igual) — a tela não vira oráculo.
   */
  async resetPasswordWithCode(
    email: string,
    code: string,
    newPassword: string,
  ): Promise<AuthResponse> {
    const user = await this.usersRepository.findByEmail(email);
    const result = user?.passwordHash ? await this.resetCodes.consume(user.id, code) : 'invalid';
    if (!user || result !== 'ok') {
      throw new UnauthorizedException({
        errorCode: 'INVALID_RESET_CODE',
        message: 'Código inválido ou expirado. Confira o SMS ou peça um novo código.',
      });
    }
    return this.applyNewPassword(user, newPassword);
  }

  /** Troca de senha por quem está logado — não depende de e-mail/SMS configurados. */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<AuthResponse> {
    const user = await this.usersRepository.findById(userId);
    const matches = await bcrypt.compare(
      currentPassword,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    // 400 e não 401: o site trata 401 como sessão expirada e tentaria renová-la.
    if (!user || !user.passwordHash || !matches) {
      throw new BadRequestException({
        errorCode: 'WRONG_PASSWORD',
        message: 'A senha atual não confere.',
      });
    }
    return this.applyNewPassword(user, newPassword);
  }

  /** Troca a senha (derrubando sessões antigas via `pwv`), avisa por e-mail e abre sessão nova. */
  private async applyNewPassword(user: UserRecord, newPassword: string): Promise<AuthResponse> {
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    const updated = await this.usersRepository.updatePasswordHash(user.id, passwordHash);
    this.loginLockout.clear(updated.email);
    // Aviso de segurança: se não foi o dono da conta, é assim que ele fica
    // sabendo. Fire-and-forget pelo mesmo motivo do e-mail de verificação
    // em `register` — a senha já foi trocada, falhar aqui não desfaz nada.
    const { subject, html } = passwordChangedEmail(
      `${this.config.get('WEB_APP_URL', { infer: true })}/esqueci-senha`,
    );
    this.emailSender
      .send({ to: updated.email, subject, html })
      .catch((error) =>
        this.logger.error(
          `Falha ao enviar aviso de senha alterada para "${updated.email}": ${error}`,
        ),
      );
    return this.issueTokenPair(updated);
  }

  async updatePreferences(userId: string, marketingOptIn: boolean): Promise<AuthenticatedUser> {
    const updated = await this.usersRepository.setMarketingOptIn(userId, marketingOptIn);
    return toAuthenticatedUser(updated);
  }

  async requestEmailVerification(userId: string): Promise<void> {
    const user = await this.usersRepository.findById(userId);
    if (!user || user.emailVerifiedAt) return;
    await this.sendVerificationEmail(user);
  }

  async verifyEmail(token: string): Promise<void> {
    const payload = await this.verifyToken(token);
    if (payload.type !== 'email_verification') {
      throw new UnauthorizedException({
        errorCode: 'INVALID_VERIFICATION_TOKEN',
        message: 'Este link de verificação é inválido ou já expirou.',
      });
    }
    await this.usersRepository.markEmailVerified(payload.sub);
  }

  private async sendVerificationEmail(user: UserRecord): Promise<void> {
    const token = await this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        type: 'email_verification',
      } satisfies JwtPayload,
      { expiresIn: EMAIL_VERIFICATION_EXPIRES_IN },
    );
    const verifyUrl = `${this.config.get('WEB_APP_URL', { infer: true })}/verificar-email?token=${token}`;
    const { subject, html } = emailVerificationEmail(verifyUrl);
    await this.emailSender.send({ to: user.email, subject, html });
  }

  // Genérico de propósito (assinatura inválida ou expirada, qualquer tipo
  // de token) — cada chamador decide a mensagem certa para o próprio
  // contexto depois de checar `payload.type` (ver `refresh`,
  // `resetPassword`, `verifyEmail`).
  private async verifyToken(token: string): Promise<JwtPayload> {
    try {
      return await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.config.get('JWT_SECRET', { infer: true }),
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException({
        errorCode: 'INVALID_TOKEN',
        message: 'Este link é inválido ou já expirou.',
      });
    }
  }

  private async issueTokenPair(user: UserRecord): Promise<AuthResponse> {
    const basePayload = { sub: user.id, email: user.email, role: user.role };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync({ ...basePayload, type: 'access' } satisfies JwtPayload, {
        expiresIn: this.config.get('JWT_EXPIRES_IN', { infer: true }),
      }),
      this.jwtService.signAsync(
        { ...basePayload, type: 'refresh', pwv: passwordVersionOf(user) } satisfies JwtPayload,
        { expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', { infer: true }) },
      ),
    ]);
    return { user: toAuthenticatedUser(user), accessToken, refreshToken };
  }
}

/** Ver o comentário de `pwv` em `jwt-payload.ts` — fragmento curto, não o hash inteiro (não precisa, só precisa mudar quando a senha muda). */
function computePasswordVersion(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
}

/** `undefined` pra conta só-OAuth (sem senha própria — nada pra versionar). */
function passwordVersionOf(user: UserRecord): string | undefined {
  return user.passwordHash ? computePasswordVersion(user.passwordHash) : undefined;
}

function toAuthenticatedUser(user: UserRecord): AuthenticatedUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    phone: user.phone,
    marketingOptIn: user.marketingOptIn,
  };
}
