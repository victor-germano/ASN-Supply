'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { AdminQuestion } from '@asn/types';
import { Badge, Button, Text } from '@asn/ui';
import { inputClassName } from '@/components/form/formStyles';
import { answerQuestionAction, deleteQuestionAction } from '@/actions/adminStore';

export function QuestionsManager({ questions }: { questions: AdminQuestion[] }) {
  if (questions.length === 0) {
    return <Text tone="muted">Nenhuma pergunta de cliente ainda.</Text>;
  }
  return (
    <ul className="flex flex-col gap-4">
      {questions.map((question) => (
        <QuestionItem key={`${question.productId}/${question.id}`} question={question} />
      ))}
    </ul>
  );
}

function QuestionItem({ question }: { question: AdminQuestion }) {
  const router = useRouter();
  const [answer, setAnswer] = useState(question.answer ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function finish(task: ReturnType<typeof answerQuestionAction>) {
    setError(null);
    setIsPending(true);
    const result = await task;
    setIsPending(false);
    if (!result.success) setError(result.message);
    else router.refresh();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void finish(answerQuestionAction(question.productId, question.id, answer));
  }

  return (
    <li className="border border-ink/10 p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Link
          href={`/produtos/${question.productId}`}
          className="text-xs uppercase tracking-wider underline underline-offset-4"
        >
          {question.productName}
        </Link>
        <Badge tone={question.answer ? 'olive' : 'error'}>
          {question.answer ? 'Respondida' : 'Sem resposta'}
        </Badge>
      </div>
      <Text size="sm" className="mb-3">
        <strong>{question.askerName}:</strong> {question.question}
      </Text>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <textarea
          aria-label="Resposta"
          rows={2}
          required
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Escreva a resposta que aparecerá na página do produto"
          className={`${inputClassName} h-auto py-3`}
        />
        <div className="flex gap-3">
          <Button type="submit" size="sm" isLoading={isPending}>
            {question.answer ? 'Atualizar resposta' : 'Responder'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (window.confirm('Excluir esta pergunta?')) {
                void finish(deleteQuestionAction(question.productId, question.id));
              }
            }}
          >
            Excluir
          </Button>
        </div>
        {error && (
          <Text size="sm" className="text-error" role="alert">
            {error}
          </Text>
        )}
      </form>
    </li>
  );
}
