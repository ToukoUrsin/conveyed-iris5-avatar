import Watch from "./pages/Watch";
import Be from "./pages/Be";
import Check from "./pages/Check";
import How from "./pages/How";
import Record from "./pages/Record";
import ReportPage from "./pages/ReportPage";

export default function App() {
  const p = location.pathname.replace(/\/+$/, "") || "/";
  if (p === "/be") return <Be />;
  if (p === "/check") return <Check />;
  if (p === "/how") return <How />;
  if (p === "/record") return <Record />;
  if (p === "/report") return <ReportPage />;
  if (p !== "/") return (<div style={{ padding: 32, fontFamily: "system-ui" }}><h1>Page not found</h1><p><a href="/">Go to Conveyed</a></p></div>);
  return <Watch />;
}
