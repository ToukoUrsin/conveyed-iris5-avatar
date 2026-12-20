import Watch from "./pages/Watch";
import Be from "./pages/Be";
import Check from "./pages/Check";
import How from "./pages/How";

export default function App() {
  const p = location.pathname.replace(/\/+$/, "") || "/";
  if (p === "/be") return <Be />;
  if (p === "/check") return <Check />;
  if (p === "/how") return <How />;
  return <Watch />;
}
