
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { AuthProvider, useAuth } from "@/store/AuthContext";
import { StoreProvider } from "@/store/StoreContext";
import { ToastHost } from "@/components/ui/Toast";
import LoginPage from "@/pages/LoginPage";
import DashboardLayout from "@/components/layout/DashboardLayout";
import DashboardPage from "@/pages/DashboardPage";
import VarietiesPage, { VarietyDetailPage } from "@/pages/VarietiesPage";
import SuppliersPage, { SupplierDetailPage } from "@/pages/SuppliersPage";
import ReceiptsPage from "@/pages/ReceiptsPage";
import IssuesPage from "@/pages/IssuesPage";
import LossesPage from "@/pages/LossesPage";
import InventoryPage from "@/pages/InventoryPage";
import MovementsPage from "@/pages/MovementsPage";
import ReportsPage from "@/pages/ReportsPage";
import UsersPage from "@/pages/UsersPage";
import SettingsPage from "@/pages/SettingsPage";

type Route =
  | "dashboard"
  | "varieties"
  | "varieties-detail"
  | "suppliers"
  | "suppliers-detail"
  | "receipts"
  | "issues"
  | "losses"
  | "inventory"
  | "movements"
  | "reports"
  | "users"
  | "settings";

function AppShell() {
  const { user, loading } = useAuth();

  const [route, setRoute] = useState<Route>("dashboard");
  const [detailId, setDetailId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-cream-100">
        <Loader2 className="h-6 w-6 animate-spin text-palm-700" />
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  function navigate(id: string, param?: string) {
    setRoute(id as Route);
    setDetailId(param ?? null);

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  let page: React.ReactNode = null;

  switch (route) {
    case "dashboard":
      page = <DashboardPage onNavigate={navigate} />;
      break;
    case "varieties":
      page = <VarietiesPage onOpenDetail={(id) => navigate("varieties-detail", id)} />;
      break;
    case "varieties-detail":
      page = <VarietyDetailPage id={detailId ?? ""} onBack={() => navigate("varieties")} />;
      break;
    case "suppliers":
      page = <SuppliersPage onOpenDetail={(id) => navigate("suppliers-detail", id)} />;
      break;
    case "suppliers-detail":
      page = <SupplierDetailPage id={detailId ?? ""} onBack={() => navigate("suppliers")} />;
      break;
    case "receipts":
      page = <ReceiptsPage />;
      break;
    case "issues":
      page = <IssuesPage />;
      break;
    case "losses":
      page = <LossesPage />;
      break;
    case "inventory":
      page = <InventoryPage />;
      break;
    case "movements":
      page = <MovementsPage />;
      break;
    case "reports":
      page = <ReportsPage />;
      break;
    case "users":
      page = <UsersPage />;
      break;
    case "settings":
      page = <SettingsPage />;
      break;
    default:
      page = <DashboardPage onNavigate={navigate} />;
  }

  return (
    <DashboardLayout active={route} onNavigate={navigate}>
      {page}
    </DashboardLayout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <StoreProvider>
        <AppShell />
        <ToastHost />
      </StoreProvider>
    </AuthProvider>
  );
}
