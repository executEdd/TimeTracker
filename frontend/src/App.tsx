import { useState } from 'react';
import Catalog from './pages/Catalog';
import DailyReview from './pages/DailyReview';
import LearnedRules from './pages/LearnedRules';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

const pages = [
  { name: 'Revisión diaria', Page: DailyReview },
  { name: 'Reportes', Page: Reports },
  { name: 'Catálogo', Page: Catalog },
  { name: 'Reglas aprendidas', Page: LearnedRules },
  { name: 'Ajustes', Page: Settings },
];

export default function App() {
  const [current, setCurrent] = useState(0);
  const { Page } = pages[current];

  return (
    <div className="min-h-screen">
      <nav className="flex gap-4 border-b px-6 py-3">
        {pages.map(({ name }, i) => (
          <button
            key={name}
            onClick={() => setCurrent(i)}
            className={i === current ? 'font-semibold' : 'text-gray-500'}
          >
            {name}
          </button>
        ))}
      </nav>
      <main className="p-6">
        <Page />
      </main>
    </div>
  );
}
