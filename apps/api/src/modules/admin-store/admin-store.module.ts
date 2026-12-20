import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminStoreController } from './admin-store.controller';
import { AdminStoreRepository } from './admin-store.repository';

/** Gestão do que antes só dava pra ver/mexer direto no banco: cupons, perguntas, avaliações e newsletter. */
@Module({
  imports: [AuthModule],
  controllers: [AdminStoreController],
  providers: [AdminStoreRepository],
})
export class AdminStoreModule {}
