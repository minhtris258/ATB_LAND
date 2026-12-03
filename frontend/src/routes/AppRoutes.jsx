import { Routes, Route } from 'react-router-dom';
import AdminRoute from '../components/auth/AdminRoute';
import AdminLayout from '../layouts/AdminLayout';


import DashboardPage from '../pages/admin/DashboardPage';
import AccommodationsPage from '../pages/admin/AccommodationsPage';
import RentalRoomsPage from '../pages/admin/RentalRoomsPage';
import AmenitiesPage from '../pages/admin/AmenitiesPage';
import BookingsPage from '../pages/admin/BookingsPage';
import RatingsPage from '../pages/admin/RatingsPage';
import ProfitManagementPage from '../pages/admin/ProfitManagementPage';
import UsersPage from '../pages/admin/UsersPage';

import HostLayout from '../layouts/HostLayout';
import HostOverviewPage from '../pages/host/HostOverviewPage';
import HostAccommodationsPage from '../pages/host/HostAccommodationsPage';
import HostRentalRoomsPage from '../pages/host/HostRentalRoomsPage';
import HostBookingsPage from '../pages/host/HostBookingsPage';
import HostRatingsPage from '../pages/host/HostRatingsPage';
import HostProfitSummaryPage from '../pages/host/HostProfitSummaryPage';

//auth
import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import RegisterEnterprisePage from '../pages/auth/RegisterEnterprisePage';
// import ui
import UserLayout from '../layouts/UserLayout';
import Home from '../pages/Home';
import RoomsPage from '../pages/RoomsPage';
import GuesthousesPage from '../pages/GuesthousesPage';
import ListingDetailPage from '../pages/ListingDetailPage';
import RentalRoomDetailPage from '../pages/RentalRoomDetailPage';
import AccommodationDetailPage from '../pages/AccommodationDetailPage';
import LegalPage from '../pages/LegalPage';
import ProfilePage from '../pages/ProfilePage';



export default function AppRoutes() {
  return (
    <Routes>
      {/* Lồng các route con vào bên trong UserLayout */}
      <Route path="/" element={<UserLayout />}>
        <Route index element={<Home />} />
        <Route path="nha-nghi" element={<GuesthousesPage />} />
        <Route path="phong-tro" element={<RoomsPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/register-enterprise" element={<RegisterEnterprisePage />} />
        <Route path="/phong-tro/:slug" element={<RentalRoomDetailPage />} />
        <Route path="/nha-nghi/:slug" element={<AccommodationDetailPage />} />
        <Route path="/quy-che-phap-ly" element={<LegalPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>



      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="accommodations" element={<AccommodationsPage />} />
          <Route path="rental-rooms" element={<RentalRoomsPage />} />
          <Route path="amenities" element={<AmenitiesPage />} />
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="ratings" element={<RatingsPage />} />
          <Route path="profit" element={<ProfitManagementPage />} />
        </Route>
      </Route>
      <Route path="/host" element={<HostLayout />}>
        <Route index element={<HostOverviewPage />} />
        <Route path="accommodations" element={<HostAccommodationsPage />} />
        <Route path="rental-rooms" element={<HostRentalRoomsPage />} />
        <Route path="bookings" element={<HostBookingsPage />} />
        <Route path="ratings" element={<HostRatingsPage />} />
        <Route path="profit" element={<HostProfitSummaryPage />} />
      </Route>
      <Route
        path="*"
        element={
          <UserLayout>
            <div className="p-8 text-center">404 - Không tìm thấy trang</div>
          </UserLayout>
        }
      />
    </Routes>
  );
}