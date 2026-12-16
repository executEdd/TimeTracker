// Botón "Vincular Telegram": pide un código de un solo uso y explica cómo mandárselo al bot.
import { Send } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { api } from '../../api/client';
import IconButton from '../ui/IconButton';
import Modal from '../ui/Modal';

export default function TelegramLink() {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);

  async function openDialog() {
    setOpen(true);
    setCode(null);
    setError(false);
    const { data } = await api.POST('/me/telegram-link');
    if (data) setCode(data.code);
    else setError(true);
  }

  return (
    <>
      <IconButton icon={Send} label="Vincular Telegram" onClick={openDialog} />
      <AnimatePresence>
        {open && (
          <Modal key="telegram" title="Vincular Telegram" size="sm" onClose={() => setOpen(false)}>
            <div className="flex flex-col gap-3 text-ink-2 text-sm">
              <p>Abre el bot de TimeTracker en Telegram y mándale este mensaje:</p>
              {error ? (
                <p className="text-negative">No se pudo generar el código. Intenta de nuevo.</p>
              ) : (
                <code className="rounded-xl bg-raised px-3 py-2 text-center font-medium text-base text-ink">
                  {code ? `/vincular ${code}` : '…'}
                </code>
              )}
              <p className="text-ink-3 text-xs">
                El código vence en 10 minutos y sirve una sola vez.
              </p>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}
