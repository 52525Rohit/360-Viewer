import { BrowserRouter, Routes, Route } from "react-router-dom";
import PanoramaViewer from "./Components/PanoramaViewer/PanoramaViewer";

//import Viewer from "./Components/Viewer/Viewer";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/:projectId/:index" element={<PanoramaViewer />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
