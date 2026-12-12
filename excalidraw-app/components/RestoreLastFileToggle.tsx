import DropdownMenuItemCheckbox from "@excalidraw/excalidraw/components/dropdownMenu/DropdownMenuItemCheckbox";
import React, { useState } from "react";

import {
  isRestoreLastFileEnabled,
  setRestoreLastFileEnabled,
} from "../documentSession";

export const RestoreLastFileToggle = () => {
  const [enabled, setEnabled] = useState(isRestoreLastFileEnabled);

  return (
    <DropdownMenuItemCheckbox
      checked={enabled}
      onSelect={(event) => {
        const next = !enabled;
        setRestoreLastFileEnabled(next);
        setEnabled(next);
        event.preventDefault();
      }}
    >
      启动时恢复上次文件
    </DropdownMenuItemCheckbox>
  );
};
