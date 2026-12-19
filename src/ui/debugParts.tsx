import type { ReactNode } from 'react';

/** デバッグ用のボタンと、折りたためる分類 */
export const B = ({ id, off, on, children }: { id?: string; off?: boolean; on: () => void; children: ReactNode }) => <button type="button" data-testid={id && `debug-${id}`} disabled={off} onClick={on}>{children}</button>;
export const Box = ({ name, id, open, children }: { name: string; id?: string; open?: boolean; children: ReactNode }) => <details open={open}><summary data-testid={id && `debug-${id}`}>{name}</summary><div>{children}</div></details>;
