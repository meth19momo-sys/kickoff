import { Route, Routes, Link, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import Navbar from './components/Navbar.jsx';
import CursorGlow from './components/CursorGlow.jsx';
import ScrollProgress from './components/ScrollProgress.jsx';
import Footer from './components/Footer.jsx';
import Home from './pages/Home.jsx';
import Matches from './pages/Matches.jsx';
import MatchDetail from './pages/MatchDetail.jsx';
import NewMatch from './pages/NewMatch.jsx';
import Blog from './pages/Blog.jsx';
import PostDetail from './pages/PostDetail.jsx';
import NewPost from './pages/NewPost.jsx';
import Rooms, { TeamHub } from './pages/Rooms.jsx';
import Community from './pages/Community.jsx';
import FootballFields from './pages/FootballFields.jsx';
import BonsPlans from './pages/BonsPlans.jsx';

export default function App() {
  const location = useLocation();
  const isHome = location.pathname === '/';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="app">
      <CursorGlow />
      <ScrollProgress />
      <Navbar />
      <main key={location.pathname} className={`main ${isHome ? 'main-home' : 'page-enter'}`}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/rooms" element={<Rooms />} />
          <Route path="/rooms/:code" element={<Rooms />} />
          <Route path="/team" element={<TeamHub />} />
          <Route path="/team/:code" element={<Rooms />} />
          <Route path="/community" element={<Community />} />
          <Route path="/terrains" element={<FootballFields />} />
          <Route path="/bons-plans" element={<BonsPlans />} />
          <Route path="/matches" element={<Matches />} />
          <Route path="/matches/new" element={<NewMatch />} />
          <Route path="/matches/:id" element={<MatchDetail />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/new" element={<NewPost />} />
          <Route path="/blog/:id" element={<PostDetail />} />
          <Route path="*" element={<div className="empty">Page introuvable. <Link to="/">Retour à l'accueil</Link></div>} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}
