import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, GitBranch, Plus, RotateCcw, X } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { useBranchMap } from '../../hooks/entities/useBranchMap';
import { parseBranchMapMessage } from '../../utils/parseBranchMapMessage';
import type { BranchMapMatchType, BranchMapRule } from '../../types/branchMap';
import type { BaseMismatchReason } from '../../utils/baseClassification';

interface BranchMapModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TabId = 'view' | 'edit' | 'paste';

const MISMATCH_OPTIONS: BaseMismatchReason[] = [
  'homolog_wrong_base',
  'antecipar_wrong_base',
  'feature_wrong_base',
  'feature_on_pre_release',
];

function cloneRules(rules: BranchMapRule[]): BranchMapRule[] {
  return rules.map((rule) => ({ ...rule, branches: [...rule.branches] }));
}

function formatUpdatedAt(value?: string): string {
  if (!value) return 'padrão';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR');
}

function newRule(): BranchMapRule {
  return {
    id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: 'Nova regra',
    matchType: 'prefix',
    pattern: '',
    branches: ['develop'],
    mismatchKind: 'feature_wrong_base',
  };
}

export const BranchMapModal: React.FC<BranchMapModalProps> = ({ isOpen, onClose }) => {
  const { config, isLoading, isError, save, reset } = useBranchMap();
  const [tab, setTab] = useState<TabId>('view');
  const [draft, setDraft] = useState<BranchMapRule[]>([]);
  const [paste, setPaste] = useState('');
  const [pasteError, setPasteError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setTab('view');
    setDraft(cloneRules(config?.rules || []));
    setPaste('');
    setPasteError('');
  }, [isOpen, config]);

  if (!isOpen) return null;

  const updateRule = (id: string, patch: Partial<BranchMapRule>) => {
    setDraft((current) => current.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)));
  };

  const moveRule = (index: number, direction: -1 | 1) => {
    setDraft((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      const [item] = next.splice(index, 1);
      if (!item) return current;
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleInterpret = () => {
    const parsed = parseBranchMapMessage(paste);
    if (parsed.length === 0) {
      setPasteError('Não reconheci regras nessa mensagem.');
      return;
    }
    setPasteError('');
    setDraft(parsed);
    setTab('edit');
  };

  const handleSave = () => {
    void save
      .mutateAsync({
        rules: draft,
        sourceNote: config?.sourceNote,
      })
      .catch(() => undefined);
  };

  return (
    <div
      className="cr-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      data-testid="branch-map-modal"
    >
      <div
        className="cr-modal-panel bg-card border rounded-xl w-full max-w-3xl shadow-2xl overflow-hidden text-foreground flex flex-col max-h-[85vh]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="p-4 border-b bg-muted/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <GitBranch className="size-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold">Mapa de branches</h2>
              <p className="text-[11px] text-muted-foreground truncate">
                Última atualização: {formatUpdatedAt(config?.updatedAt)}
                {config?.sourceNote ? ` · ${config.sourceNote}` : ''}
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} aria-label="Fechar">
            <X className="size-4" />
          </Button>
        </div>

        <div className="px-4 pt-3 flex items-center gap-1" role="tablist">
          {(
            [
              ['view', 'Mapa atual'],
              ['edit', 'Editar regras'],
              ['paste', 'Colar aviso do gestor'],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              variant={tab === id ? 'secondary' : 'ghost'}
              size="xs"
              onClick={() => setTab(id)}
              data-testid={`branch-map-tab-${id}`}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {isLoading ? <p className="text-xs text-muted-foreground">Carregando mapa…</p> : null}
          {isError ? (
            <p className="text-xs text-destructive">Não foi possível carregar o mapa salvo. O padrão em memória continua valendo.</p>
          ) : null}

          {tab === 'view' && (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="text-left text-muted-foreground border-b">
                  <th className="py-2 pr-3 font-medium">Tipo de tarefa</th>
                  <th className="py-2 pr-3 font-medium">Branches permitidas</th>
                  <th className="py-2 pr-3 font-medium">Nota</th>
                  <th className="py-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {(config?.rules || []).map((rule) => (
                  <tr key={rule.id} className="border-b border-border/60 align-top">
                    <td className="py-2 pr-3 font-medium">{rule.label}</td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-wrap gap-1">
                        {rule.branches.map((branch) => (
                          <span
                            key={branch}
                            className="font-mono text-[11px] rounded-md bg-muted px-1.5 py-0.5"
                          >
                            {branch}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-muted-foreground">{rule.note || '—'}</td>
                    <td className="py-2">
                      {rule.frozen ? <Badge variant="outline">Encerrando</Badge> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'edit' && (
            <div className="space-y-3">
              {draft.map((rule, index) => (
                <div key={rule.id} className="rounded-lg border p-3 space-y-2 bg-muted/20">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={rule.label}
                      onChange={(event) => updateRule(rule.id, { label: event.target.value })}
                      aria-label="Rótulo da regra"
                      className="h-8 text-xs"
                    />
                    <select
                      value={rule.matchType}
                      onChange={(event) =>
                        updateRule(rule.id, { matchType: event.target.value as BranchMapMatchType })
                      }
                      aria-label="Tipo de comparação"
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                    >
                      <option value="prefix">prefixo</option>
                      <option value="regex">regex</option>
                      <option value="fallback">fallback</option>
                    </select>
                    <Input
                      value={rule.pattern}
                      onChange={(event) => updateRule(rule.id, { pattern: event.target.value })}
                      aria-label="Padrão"
                      placeholder="[Antecipar 26.7]"
                      disabled={rule.matchType === 'fallback'}
                      className="h-8 text-xs font-mono"
                    />
                    <Input
                      value={rule.branches.join(', ')}
                      onChange={(event) =>
                        updateRule(rule.id, {
                          branches: event.target.value
                            .split(',')
                            .map((part) => part.trim())
                            .filter(Boolean),
                        })
                      }
                      aria-label="Branches"
                      placeholder="julho-26, release"
                      className="h-8 text-xs font-mono"
                    />
                    <Input
                      value={rule.note || ''}
                      onChange={(event) => updateRule(rule.id, { note: event.target.value || undefined })}
                      aria-label="Nota"
                      placeholder="Nota"
                      className="h-8 text-xs"
                    />
                    <select
                      value={rule.mismatchKind}
                      onChange={(event) =>
                        updateRule(rule.id, { mismatchKind: event.target.value as BaseMismatchReason })
                      }
                      aria-label="Tipo de divergência"
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                    >
                      {MISMATCH_OPTIONS.map((kind) => (
                        <option key={kind} value={kind}>
                          {kind}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <label className="mr-2 inline-flex items-center gap-1.5 text-[11px]">
                      <input
                        type="checkbox"
                        checked={Boolean(rule.frozen)}
                        onChange={(event) => updateRule(rule.id, { frozen: event.target.checked })}
                      />
                      Congelada
                    </label>
                    <Button type="button" variant="ghost" size="xs" onClick={() => moveRule(index, -1)} disabled={index === 0} aria-label="Mover para cima">
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button type="button" variant="ghost" size="xs" onClick={() => moveRule(index, 1)} disabled={index === draft.length - 1} aria-label="Mover para baixo">
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setDraft((current) => current.filter((item) => item.id !== rule.id))}
                    >
                      Remover
                    </Button>
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="xs" onClick={() => setDraft((current) => [...current, newRule()])}>
                <Plus className="size-3.5" />
                Adicionar regra
              </Button>
            </div>
          )}

          {tab === 'paste' && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Cole o aviso do Cristiano. A interpretação abre no editor para revisar antes de salvar.
              </p>
              <textarea
                value={paste}
                onChange={(event) => setPaste(event.target.value)}
                data-testid="branch-map-paste"
                className="min-h-48 w-full rounded-md border bg-background px-3 py-2 text-xs font-mono"
                placeholder={'[Antecipar 26.7] - julho-26 e release'}
              />
              {pasteError ? <p className="text-xs text-destructive">{pasteError}</p> : null}
              <Button type="button" size="sm" onClick={handleInterpret} data-testid="branch-map-parse-btn">
                Interpretar mensagem
              </Button>
            </div>
          )}
        </div>

        <div className="p-4 border-t flex flex-wrap items-center justify-end gap-2">
          {save.isError ? <p className="mr-auto text-xs text-destructive">Falha ao salvar o mapa.</p> : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={reset.isPending}
            onClick={() => {
              void reset.mutateAsync().catch(() => undefined);
            }}
          >
            <RotateCcw className="size-3.5" />
            Restaurar padrão
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={save.isPending || draft.length === 0}
            onClick={handleSave}
            data-testid="branch-map-save-btn"
          >
            Salvar e aplicar
          </Button>
        </div>
      </div>
    </div>
  );
};
