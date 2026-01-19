import { BrowserRouter } from "react-router-dom";
import HomePage from "./pages/HomePage";
import AppRouter from "./routes/Router";

export default function App() {
  return (
    <BrowserRouter>
      <AppRouter />
    </BrowserRouter>
  );
}
