/** Where the source code and the license can be read. */
export const SOURCE_URL = 'https://github.com/appstack-lab/beatvote';

/**
 * The GPL's "Appropriate Legal Notices": copyright, no warranty, the license and where to read it. Under GPL-3.0
 * section 5(d) modified versions have to keep showing them, and the NOTICE file adds that they have to name
 * BeatVote by appstack-lab as their origin.
 */
export function LegalNotice() {
  return (
    <footer className="legal">
      BeatVote © 2026 appstack-lab · Free software under the{' '}
      <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener noreferrer">
        GPL-3.0
      </a>
      , without any warranty ·{' '}
      <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
        Source code
      </a>
    </footer>
  );
}
