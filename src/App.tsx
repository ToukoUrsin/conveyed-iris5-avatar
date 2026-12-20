import Watch from "./pages/Watch";
import Be from "./pages/Be";
import Check from "./pages/Check";
import How from "./pages/How";
import Record from "./pages/Record";

export default function App() {
  const p = location.pathname.replace(/\/+$/, "") || "/";
  if (p === "/be") return <Be />;
  if (p === "/check") return <Check />;
  if (p === "/how") return <How />;
  if (p === "/record") return <Record />;
  return <Watch />;
}
