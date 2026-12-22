import {
  matchEnum,
  matchString,
  path,
  search,
  string,
  url,
  withDefault,
} from "@micro-router/core";

export const HomePath = path("/");
export const DocumentsPath = path("documents");
export const DocumentsUrl = url(
  DocumentsPath,
  search({
    q: withDefault(matchString, ""),
    sort: withDefault(matchEnum(["updated", "title"]), "updated"),
  }),
);
export const ArchivedDocumentsPath = path(DocumentsPath, "archive");
export const NewDocumentPath = path(DocumentsPath, "new");

export const ViewDocumentPath = path(DocumentsPath, string("documentId"));
export const EditDocumentPath = path(ViewDocumentPath, "edit");
export const DocumentPropertiesPath = path(ViewDocumentPath, "properties");
