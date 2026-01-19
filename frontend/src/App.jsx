import { BrowserRouter } from "react-router-dom";
import { GlobalStyles } from "@mui/material";
import HomePage from "./pages/HomePage";
import AppRouter from "./routes/Router";

export default function App() {
  return (
    <BrowserRouter>
      <GlobalStyles
        styles={{
          '*': {
            margin: 0,
            padding: 0,
            boxSizing: 'border-box',
          },
          'html, body': {
            width: '100%',
            height: '100%',
            overflow: 'hidden',
          },
          '#root': {
            width: '100%',
            height: '100%',
          },
        }}
      />
      <AppRouter />
    </BrowserRouter>
  );
}
