// Usuarios, costo por hora y tarifas por cliente (solo Administrador y Superusuario).
import RatesSection from '../components/admin/RatesSection';
import UsersSection from '../components/admin/UsersSection';

export default function Users() {
  return (
    <div className="space-y-8">
      <h1 className="text-xl font-semibold">Usuarios y tarifas</h1>
      <UsersSection />
      <RatesSection />
    </div>
  );
}
