import { useAnalytics } from '@/hooks/useAnalytics';
import MainLayout from '@/layouts/MainLayout';
import { Route, Routes } from 'react-router-dom';

import Home from '@/pages/home';
import LocationList from '@/pages/locations';
import MoveList from '@/pages/move';
import PocketPage from '@/pages/pocket';
import PokemonDetail from '@/pages/pokemon';

function App() {
  // init Google Analytics
  useAnalytics();

  // Check for new releases
  // const { releases, showModal, closeModal } = useReleaseChecker();

  return (
    <>
      <Routes>
        <Route path='/' element={<MainLayout />}>
          <Route index element={<Home />} />
          <Route path='pokemon/:link' element={<PokemonDetail />} />
          <Route path='moves' element={<MoveList />} />
          <Route path='locations' element={<LocationList />} />
          <Route path='pocket' element={<PocketPage />} />
        </Route>
      </Routes>

      {/* {releases.length > 0 && (
        <ReleaseNotesModal releases={releases} isOpen={showModal} onClose={closeModal} />
      )} */}
    </>
  );
}

export default App;
