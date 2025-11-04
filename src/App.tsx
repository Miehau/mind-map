import { AppProvider } from "./context/AppContext";
import { Layout } from "./components/Layout";
import { Toaster } from "sonner";

function App() {
  return (
    <AppProvider>
      <Layout />
      <Toaster position="bottom-right" />
    </AppProvider>
  );
}

export default App;
