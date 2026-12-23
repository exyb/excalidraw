import { VERSIONS } from "@excalidraw/common";

import { getTauriInvoke } from "../data/filesystem";
import { t } from "../i18n";

import type { ExcalidrawProps, UIAppState } from "../types";

const LibraryMenuBrowseButton = ({
  theme,
  id,
  libraryReturnUrl,
}: {
  libraryReturnUrl: ExcalidrawProps["libraryReturnUrl"];
  theme: UIAppState["theme"];
  id: string;
}) => {
  const referrer =
    libraryReturnUrl || window.location.origin + window.location.pathname;
  return (
    <a
      className="library-menu-browse-button"
      href={`${import.meta.env.VITE_APP_LIBRARY_URL}?target=${
        window.name || "_blank"
      }&referrer=${referrer}&useHash=true&token=${id}&theme=${theme}&version=${
        VERSIONS.excalidrawLibrary
      }`}
      target="_excalidraw_libraries"
      onClick={(event) => {
        // WebKitGTK's WebView doesn't reliably open custom-target anchors in
        // the OS browser. On desktop, delegate the URL to the native command.
        const invoke = getTauriInvoke();
        if (!invoke) {
          return;
        }
        const url = event.currentTarget.href;
        event.preventDefault();
        void invoke("open_external_url", { url });
      }}
    >
      {t("labels.libraries")}
    </a>
  );
};

export default LibraryMenuBrowseButton;
