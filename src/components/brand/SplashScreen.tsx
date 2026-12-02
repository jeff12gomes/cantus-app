import { SelahSetLogo } from "./SelahSetLogo";

export function SplashScreen() {
  return (
    <div className="brand-splash" role="status" aria-label="Carregando SelahSet">
      <SelahSetLogo variant="large" />
      <span>Hinário &amp; Gestão de Louvor</span>
    </div>
  );
}
