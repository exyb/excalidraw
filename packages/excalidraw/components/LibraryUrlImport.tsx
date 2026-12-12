import React, { useCallback, useState } from "react";

import { toValidURL } from "@excalidraw/common";

import { validateLibraryUrl } from "../data/library";
import { t } from "../i18n";

import { useExcalidrawAPI, useExcalidrawSetAppState } from "./App.context";
import { LinkIcon, PlusIcon } from "./icons";
import { TextField } from "./TextField";

import "./LibraryUrlImport.scss";

const translate = t as (key: string) => string;

/**
 * Lets users install a library from a `.excalidrawlib` URL without relying on
 * the web-only `#addLibrary` return-url flow, which doesn't work when the
 * editor runs under a custom protocol (e.g. the Tauri desktop app).
 */
export const LibraryUrlImport = () => {
  const api = useExcalidrawAPI();
  const setAppState = useExcalidrawSetAppState();
  const [expanded, setExpanded] = useState(false);
  const [url, setUrl] = useState("");
  const [isImporting, setIsImporting] = useState(false);

  const close = useCallback(() => {
    setExpanded(false);
    setUrl("");
  }, []);

  const importFromUrl = useCallback(async () => {
    if (!api || isImporting) {
      return;
    }
    const raw = url.trim();
    if (!raw) {
      return;
    }
    setIsImporting(true);
    try {
      const libraryUrl = toValidURL(decodeURIComponent(raw));
      // Uses the same allowlist as the hash-based import to avoid fetching
      // arbitrary URLs.
      validateLibraryUrl(libraryUrl);
      const response = await fetch(libraryUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      await api.updateLibrary({
        libraryItems: blob,
        prompt: true,
        merge: true,
        defaultStatus: "published",
        openLibraryMenu: true,
      });
      close();
    } catch (error: any) {
      const isInvalidUrl =
        error?.message?.startsWith("Invalid or disallowed library URL") ||
        error?.name === "TypeError";
      setAppState({
        errorMessage: isInvalidUrl
          ? translate("library.addFromUrl.invalidUrl")
          : translate("alerts.importLibraryError"),
      });
    } finally {
      setIsImporting(false);
    }
  }, [api, close, isImporting, setAppState, url]);

  if (!expanded) {
    return (
      <button
        type="button"
        className="library-url-import__trigger"
        title={translate("library.addFromUrl.title")}
        aria-label={translate("library.addFromUrl.title")}
        onClick={() => setExpanded(true)}
      >
        {PlusIcon}
        <span>{translate("library.addFromUrl.shortLabel")}</span>
      </button>
    );
  }

  return (
    <div className="library-url-import">
      <div className="library-url-import__row">
        <TextField
          value={url}
          onChange={setUrl}
          placeholder={translate("library.addFromUrl.placeholder")}
          icon={LinkIcon}
          fullWidth
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              importFromUrl();
            } else if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
          }}
        />
      </div>
      <div className="library-url-import__actions">
        <button
          type="button"
          className="library-url-import__btn"
          onClick={close}
        >
          {translate("library.addFromUrl.cancel")}
        </button>
        <button
          type="button"
          className="library-url-import__btn library-url-import__btn--primary"
          onClick={importFromUrl}
          disabled={isImporting || !url.trim()}
        >
          {isImporting
            ? translate("library.addFromUrl.importing")
            : translate("library.addFromUrl.add")}
        </button>
      </div>
    </div>
  );
};
