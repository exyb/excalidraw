import React, { useState } from "react";

import { t } from "../i18n";

import { Dialog } from "./Dialog";
import { TextField } from "./TextField";

import "./LibraryCategoryDialog.scss";

const NEW_CATEGORY_VALUE = "__new__";

export const LibraryCategoryDialog = ({
  title,
  categories,
  initialCategory = "",
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  categories: readonly string[];
  initialCategory?: string;
  confirmLabel: string;
  onConfirm: (category: string) => void;
  onClose: () => void;
}) => {
  const [choice, setChoice] = useState<string>(
    initialCategory && categories.includes(initialCategory)
      ? initialCategory
      : "",
  );
  const [newName, setNewName] = useState("");

  const isNew = choice === NEW_CATEGORY_VALUE;
  const trimmedNewName = newName.trim();
  const canConfirm = !isNew || !!trimmedNewName;

  const confirm = () => {
    if (!canConfirm) {
      return;
    }
    onConfirm(isNew ? trimmedNewName : choice);
  };

  return (
    <Dialog
      title={title}
      size="small"
      className="library-category-dialog"
      onCloseRequest={onClose}
    >
      <div className="library-category-dialog__body">
        <label
          className="library-category-dialog__label"
          htmlFor="library-category-select"
        >
          {t("library.category.selectLabel")}
        </label>
        <select
          id="library-category-select"
          className="library-category-dialog__select"
          value={choice}
          onChange={(event) => setChoice(event.target.value)}
        >
          <option value="">{t("library.category.uncategorized")}</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
          <option value={NEW_CATEGORY_VALUE}>
            {t("library.category.createNew")}
          </option>
        </select>
        {isNew && (
          <TextField
            value={newName}
            onChange={setNewName}
            placeholder={t("library.category.namePlaceholder")}
            fullWidth
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                confirm();
              }
            }}
          />
        )}
      </div>
      <div className="library-category-dialog__actions">
        <button
          type="button"
          className="library-category-dialog__btn"
          onClick={onClose}
        >
          {t("buttons.cancel")}
        </button>
        <button
          type="button"
          className="library-category-dialog__btn library-category-dialog__btn--primary"
          onClick={confirm}
          disabled={!canConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
};
