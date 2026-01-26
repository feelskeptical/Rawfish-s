import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "@mui/material/styles";
import { GlobalStyles } from "@mui/material";
import { RecoilRoot } from 'recoil';
import { theme } from './theme/theme';
import AppRouter from "./routes/Router";

export default function App() {
  return (
    <RecoilRoot>
      <ThemeProvider theme={theme}>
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
                minHeight: '100vh',
                overflow: 'auto',
              },
              '#root': {
                width: '100%',
                minHeight: '100vh',
              },
            }}
          />
          <AppRouter />
        </BrowserRouter>
      </ThemeProvider>
    </RecoilRoot>
  );
}
