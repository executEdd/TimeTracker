import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import ExternalActivity from './components/ExternalActivity';
import IdlePrompt from './components/IdlePrompt';
import ManualActivity from './components/ManualActivity';
import TrayMenu from './components/TrayMenu';

// Cada aviso se abre en su propia ventana; la etiqueta de la ventana decide qué se muestra.
const views = {
  tray: TrayMenu,
  idle: IdlePrompt,
  external: ExternalActivity,
  manual: ManualActivity,
};

export default function App() {
  // Fuera de Tauri (la UI sola en el navegador, para desarrollar) la vista sale de `?ventana=`.
  const label = (
    isTauri() ? getCurrentWindow().label : new URLSearchParams(location.search).get('ventana')
  ) as keyof typeof views;
  const View = views[label] ?? TrayMenu;
  return <View />;
}
