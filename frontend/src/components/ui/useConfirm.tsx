// Confirmación con el estilo de la web, en lugar de window.confirm:
//   const [confirm, dialog] = useConfirm();
//   if (await confirm({ title, message, action: 'Descartar', danger: true })) …
//   …y en el JSX: {dialog}
import { AnimatePresence } from 'motion/react';
import { type ReactNode, useState } from 'react';
import Button from './Button';
import Modal, { ModalActions } from './Modal';

interface Options {
  title: string;
  message: ReactNode;
  action: string;
  danger?: boolean;
}

export default function useConfirm() {
  const [request, setRequest] = useState<(Options & { resolve: (ok: boolean) => void }) | null>(
    null,
  );

  const confirm = (options: Options) =>
    new Promise<boolean>((resolve) => setRequest({ ...options, resolve }));

  const answer = (ok: boolean) => {
    request?.resolve(ok);
    setRequest(null);
  };

  const dialog = (
    <AnimatePresence>
      {request && (
        <Modal key="confirm" title={request.title} size="sm" onClose={() => answer(false)}>
          <p className="text-ink-2 text-sm">{request.message}</p>
          <ModalActions>
            <Button variant="ghost" onClick={() => answer(false)}>
              Cancelar
            </Button>
            <Button variant={request.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>
              {request.action}
            </Button>
          </ModalActions>
        </Modal>
      )}
    </AnimatePresence>
  );

  return [confirm, dialog] as const;
}
