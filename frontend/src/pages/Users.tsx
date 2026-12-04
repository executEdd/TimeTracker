// Usuarios, costo por hora y tarifas por cliente (solo Administrador y Superusuario).
import RatesSection from '../components/admin/RatesSection';
import UsersSection from '../components/admin/UsersSection';
import PageHeader from '../components/ui/PageHeader';

export default function Users() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Usuarios y tarifas"
        description="Quién entra, cuánto le cuesta al despacho su hora y cuánto se cobra a cada cliente"
      />
      <UsersSection />
      <RatesSection />
    </div>
  );
}
