import React, { useState } from 'react';
import yup, { safeValidateSync } from '../../utils/yup';
import { Send, X } from 'lucide-react';
import { Button } from '../ui/button';

const commentSchema = yup.object().shape({
  note: yup
    .string()
    .trim()
    .min(3, 'O comentário deve ter no mínimo 3 caracteres')
    .required('Comentário é obrigatório'),
});

export interface CommentFormData {
  line: number;
  file_path: string;
  note: string;
}

interface InlineCommentFormProps {
  line: number;
  filePath: string;
  onSubmitComment: (data: CommentFormData) => void;
  onCancel: () => void;
}

export const InlineCommentForm: React.FC<InlineCommentFormProps> = ({
  line,
  filePath,
  onSubmitComment,
  onCancel,
}) => {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    const validation = safeValidateSync(commentSchema, { note });
    if (validation.success === false) {
      setError(validation.errors[0]);
      return;
    }

    setError(null);
    onSubmitComment({
      line,
      file_path: filePath,
      note: validation.data.note,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-3 my-2 bg-card border border-primary/40 rounded-md shadow-lg space-y-2 text-xs"
      data-testid="inline-comment-form"
    >
      <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground border-b pb-1.5">
        <span>
          Comentar na linha <strong className="text-primary">#{line}</strong> de{' '}
          <span className="text-foreground">{filePath}</span>
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Escreva seu comentário de code review no GitLab..."
        rows={3}
        className="w-full p-2 bg-background border rounded-md text-foreground text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
        data-testid="comment-note-input"
      />

      {error && (
        <p className="text-destructive text-[11px] font-medium" data-testid="comment-error">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" data-testid="submit-comment-button">
          <Send className="w-3 h-3" /> Enviar para GitLab
        </Button>
      </div>
    </form>
  );
};