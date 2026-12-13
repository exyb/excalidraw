import DropdownMenuItemCheckbox from "@excalidraw/excalidraw/components/dropdownMenu/DropdownMenuItemCheckbox";
import React, { useState } from "react";

import {
  isShowFullPathInTitleEnabled,
  setShowFullPathInTitleEnabled,
} from "../recentFiles";

export const ShowFullPathToggle = ({ onChange }: { onChange?: () => void }) => {
  const [enabled, setEnabled] = useState(isShowFullPathInTitleEnabled);

  return (
    <DropdownMenuItemCheckbox
      checked={enabled}
      onSelect={(event) => {
        const next = !enabled;
        setShowFullPathInTitleEnabled(next);
        setEnabled(next);
        onChange?.();
        event.preventDefault();
      }}
    >
      标题栏显示完整路径
    </DropdownMenuItemCheckbox>
  );
};
