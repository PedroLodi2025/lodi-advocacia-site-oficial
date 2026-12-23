import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch } from "wouter";
import { AuthProvider } from "@/hooks/useAuth";
import ProtectedRoute from "@/components/ProtectedRoute";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import AdminPanel from "./pages/AdminPanel";
import EditorialPreviewPage from "./pages/EditorialPreviewPage";
import EditorialPublishedPage from "./pages/EditorialPublishedPage";
import Privacy from "./pages/Privacy";
import LaborPage from "./pages/LaborPage";
import LegalPageLayout from "@/components/legal/LegalPageLayout";
import {
  autisticBpcPage,
  bankingAccountBlockPage,
  bankingPage,
  consumerPage,
  digitalCyberPage,
  familyPage,
  financingReviewPage,
  previdenciarioPage,
  workplaceHarassmentPage,
} from "@/lib/legalPages";
import NotFound from "./pages/NotFound";

const App = () => (
  <AuthProvider>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Switch>
        <Route path="/" component={Index} />
        <Route path="/auth" component={Auth} />
        <Route path="/admin/editorial/preview/:id">
          {() => <ProtectedRoute component={EditorialPreviewPage} />}
        </Route>
        <Route path="/admin">
          {() => <ProtectedRoute component={AdminPanel} />}
        </Route>
        <Route path="/privacidade" component={Privacy} />
        <Route path="/artigos/:slug" component={EditorialPublishedPage} />
        <Route path="/servicos/trabalhista/assedio-moral">
          {() => <LegalPageLayout page={workplaceHarassmentPage} />}
        </Route>
        <Route path="/servicos/trabalhista" component={LaborPage} />
        <Route path="/servicos/bancario/bloqueio-de-contas">
          {() => <LegalPageLayout page={bankingAccountBlockPage} />}
        </Route>
        <Route path="/servicos/bancario">
          {() => <LegalPageLayout page={bankingPage} />}
        </Route>
        <Route path="/servicos/familia">
          {() => <LegalPageLayout page={familyPage} />}
        </Route>
        <Route path="/servicos/consumidor/revisao-de-financiamentos">
          {() => <LegalPageLayout page={financingReviewPage} />}
        </Route>
        <Route path="/servicos/consumidor">
          {() => <LegalPageLayout page={consumerPage} />}
        </Route>
        <Route path="/servicos/previdenciario/bpc-loas-autismo">
          {() => <LegalPageLayout page={autisticBpcPage} />}
        </Route>
        <Route path="/servicos/previdenciario">
          {() => <LegalPageLayout page={previdenciarioPage} />}
        </Route>
        <Route path="/servicos/digital-cibernetico">
          {() => <LegalPageLayout page={digitalCyberPage} />}
        </Route>
        <Route>
          <NotFound />
        </Route>
      </Switch>
    </TooltipProvider>
  </AuthProvider>
);

export default App;
