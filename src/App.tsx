import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import AdminRoute from "@/components/AdminRoute";
import Index from "./pages/Index";
import FindTutors from "./pages/FindTutors";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";
import Bookings from "./pages/Bookings";
import EditProfile from "./pages/EditProfile";
import TutorProfile from "./pages/TutorProfile";
import Messages from "./pages/Messages";
import Groups from "./pages/Groups";
import CreateGroup from "./pages/CreateGroup";
import GroupDetail from "./pages/GroupDetail";
import PaymentSuccess from "./pages/PaymentSuccess";
import NotificationSettings from "./pages/NotificationSettings";
import Notifications from "./pages/Notifications";
import JobBoard from "./pages/JobBoard";
import JobDetail from "./pages/JobDetail";
import CreateJobPosting from "./pages/CreateJobPosting";
import SessionCalendar from "./pages/SessionCalendar";
const TutorEarnings = lazy(() => import("./pages/TutorEarnings"));
import NotFound from "./pages/NotFound";
import AIChatbot from "./components/AIChatbot";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminDisputes from "./pages/admin/AdminDisputes";
import AdminCompliance from "./pages/admin/AdminCompliance";
import AdminVerifications from "./pages/admin/AdminVerifications";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<Index />} />
            <Route path="/find-tutors" element={<FindTutors />} />
            <Route path="/tutors/:id" element={<TutorProfile />} />
            <Route path="/groups" element={<Groups />} />
            <Route path="/groups/:id" element={<GroupDetail />} />
            <Route path="/jobs" element={<JobBoard />} />
            <Route path="/jobs/:id" element={<JobDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Protected routes */}
            <Route path="/dashboard" element={
              <ProtectedRoute><Dashboard /></ProtectedRoute>
            } />
            <Route path="/profile" element={
              <ProtectedRoute><EditProfile /></ProtectedRoute>
            } />
            <Route path="/messages" element={
              <ProtectedRoute><Messages /></ProtectedRoute>
            } />
            <Route path="/bookings" element={
              <ProtectedRoute><Bookings /></ProtectedRoute>
            } />
            <Route path="/calendar" element={
              <ProtectedRoute><SessionCalendar /></ProtectedRoute>
            } />
            <Route path="/groups/new" element={
              <ProtectedRoute><CreateGroup /></ProtectedRoute>
            } />
            <Route path="/payment-success" element={
              <ProtectedRoute><PaymentSuccess /></ProtectedRoute>
            } />
            <Route path="/jobs/new" element={
              <ProtectedRoute><CreateJobPosting /></ProtectedRoute>
            } />
            <Route path="/notifications" element={
              <ProtectedRoute><Notifications /></ProtectedRoute>
            } />
            <Route path="/settings/notifications" element={
              <ProtectedRoute><NotificationSettings /></ProtectedRoute>
            } />
            <Route path="/earnings" element={
              <ProtectedRoute><Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading…</div>}><TutorEarnings /></Suspense></ProtectedRoute>
            } />

            {/* Admin routes */}
            <Route path="/admin" element={
              <AdminRoute><AdminDashboard /></AdminRoute>
            } />
            <Route path="/admin/users" element={
              <AdminRoute><AdminUsers /></AdminRoute>
            } />
            <Route path="/admin/disputes" element={
              <AdminRoute><AdminDisputes /></AdminRoute>
            } />
            <Route path="/admin/compliance" element={
              <AdminRoute><AdminCompliance /></AdminRoute>
            } />
            <Route path="/admin/verifications" element={
              <AdminRoute><AdminVerifications /></AdminRoute>
            } />

            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          <AIChatbot />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
