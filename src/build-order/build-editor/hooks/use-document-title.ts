import { useEffect } from 'react';
import { toDocumentTitle } from '../build-editor.helpers.ts';

// The title of the build in the browser tab (Kieirra 2026-11-30): each change of the title, a link opened included. The
// page itself keeps its title for the search engines.
export const useDocumentTitle = (title: string) => {
  useEffect(() => {
    document.title = toDocumentTitle(title);
  }, [title]);
};
