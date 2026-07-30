import React, { useState } from 'react';
import yup, { safeValidateSync } from '../../utils/yup';
import { Send, X } from 'lucide-react';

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
      className="p-3 my-2 bg-slate-950 border border-blue-500/40 rounded-md shadow-lg space-y-2 text-xs"
      data-testid="inline-comment-form"
    >
      <div className="flex items-center justify-between font-mono text-[11px] text-slate-400 border-b border-slate-800 pb-1.5">
        <span>
          Comentar na linha <strong className="text-blue-400">#{line}</strong> de{' '}
          <span className="text-slate-300">{filePath}</span>
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="text-slate-400 hover:text-slate-200"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Escreva seu comentário de code review no GitLab..."
        rows={3}
        className="w-full p-2 bg-slate-900 border border-slate-700 rounded text-slate-200 text-xs focus:outline-none focus:border-blue-500 resize-none"
        data-testid="comment-note-input"
      />

      {error && (
        <p className="text-rose-400 text-[11px] font-medium" data-testid="comment-error">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center gap-1.5 transition-colors shadow-md shadow-blue-600/20"
          data-testid="submit-comment-button"
        >
          <Send className="w-3 h-3" /> Enviar para GitLab
        </button>
      </div>
    </form>
  );
};
