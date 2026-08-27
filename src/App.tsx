import { useEffect } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { TransactionModalProvider } from "./context/TransactionModalContext";
import { seedCategoriesIfEmpty } from "./lib/categories";
import CalendarPage from "./pages/CalendarPage";
import DashboardPage from "./pages/DashboardPage";
import FlowPage from "./pages/FlowPage";
import FixedItemsPage from "./pages/FixedItemsPage";
import CategoryPage from "./pages/CategoryPage";

function App() {
  useEffect(() => {
    seedCategoriesIfEmpty();
  }, []);

  return (
    <HashRouter>
      <TransactionModalProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<CalendarPage />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="flow" element={<FlowPage />} />
            <Route path="fixed" element={<FixedItemsPage />} />
            <Route path="category" element={<CategoryPage />} />
          </Route>
        </Routes>
      </TransactionModalProvider>
    </HashRouter>
  );
}

export default App;
