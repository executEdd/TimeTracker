// Fondo fijo detrás del vidrio: un gris claro con dos manchas de luz muy tenues (el azul de la
// marca y un ámbar de ventana), para que el desenfoque de los paneles tenga algo que mostrar.
export default function GlassBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-[#eef1f4]">
      <div className="absolute -left-32 -top-40 h-[560px] w-[560px] rounded-full bg-[#257de0]/28 blur-[120px]" />
      <div className="absolute -bottom-48 right-[-120px] h-[520px] w-[520px] rounded-full bg-[#f5b54a]/26 blur-[120px]" />
    </div>
  );
}
