import { Link, route, useNavigator } from "@micro-router/react";
import { useDocuments } from "../context/documents";
import { DocumentsPath, NewDocumentPath, ViewDocumentPath } from "../paths";

export const DocumentsPage = route(DocumentsPath, ({ data: { search } }) => {
  const { documents } = useDocuments();
  const navigator = useNavigator();
  const activeDocuments = documents.filter(d => !d.archived);
  const shownDocuments = activeDocuments
    .filter(d => d.title.toLowerCase().includes(search.q.toLowerCase()))
    .sort((a, b) =>
      search.sort === "title"
        ? a.title.localeCompare(b.title)
        : b.updatedAt.getTime() - a.updatedAt.getTime(),
    );

  return (
    <div className="documents-page">
      <div className="page-header">
        <h1>Documents</h1>
        <Link to={NewDocumentPath} className="button primary">
          New Document
        </Link>
      </div>

      <div className="document-filters">
        <input
          type="search"
          aria-label="Filter documents"
          placeholder="Filter by title"
          value={search.q}
          onChange={e => {
            navigator.replace(DocumentsPath, {
              search: { ...search, q: e.target.value },
            });
          }}
        />
        <span>Sort by</span>
        <Link
          to={DocumentsPath}
          data={{ search: { ...search, sort: "updated" } }}
        >
          updated
        </Link>
        <Link
          to={DocumentsPath}
          data={{ search: { ...search, sort: "title" } }}
        >
          title
        </Link>
      </div>

      {activeDocuments.length === 0 ? (
        <p className="empty-state">
          No documents yet. Create one to get started!
        </p>
      ) : shownDocuments.length === 0 ? (
        <p className="empty-state">No documents match “{search.q}”.</p>
      ) : (
        <ul className="document-list">
          {shownDocuments.map(doc => (
            <li key={doc.id} className="document-item">
              <Link to={ViewDocumentPath} data={{ documentId: doc.id }}>
                <h3>{doc.title}</h3>
                <p className="document-meta">
                  Updated {doc.updatedAt.toLocaleDateString()}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});
