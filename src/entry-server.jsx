// Build-time only: renders a page of the site to HTML, so search engines and AI tools that do not run JavaScript
// still read the full page (course details, outlines, class dates). scripts/prerender.js calls render() per page.
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import App from './App';
import { initCatalog } from './data/catalog';
import courses from './data/courses.json';

initCatalog(courses);

export function render(url) {
  return renderToString(<StaticRouter location={url}><App /></StaticRouter>);
}
