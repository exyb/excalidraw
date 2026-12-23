import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  KEYS,
  MIME_TYPES,
  arrayToMap,
  nextAnimationFrame,
} from "@excalidraw/common";

import { duplicateElements } from "@excalidraw/element";

import clsx from "clsx";

import { deburr } from "../deburr";

import {
  activeLibraryCategoryAtom,
  getLibraryCategories,
  UNCATEGORIZED,
  useLibraryCategories,
} from "../data/libraryCategories";
import { useLibraryCache, useLibraryItemSvg } from "../hooks/useLibraryItemSvg";
import { useScrollPosition } from "../hooks/useScrollPosition";
import { t } from "../i18n";

import {
  useApp,
  useEditorInterface,
  useExcalidrawSetAppState,
} from "./App.context";
import ConfirmDialog from "./ConfirmDialog";
import { LibraryCategoryDialog } from "./LibraryCategoryDialog";
import { LibraryHoverPreview } from "./LibraryHoverPreview";
import type { LibraryHoverPreviewState } from "./LibraryHoverPreview";
import { LibraryMenuControlButtons } from "./LibraryMenuControlButtons";
import { LibraryDropdownMenu } from "./LibraryMenuHeaderContent";
import {
  LibraryMenuSection,
  LibraryMenuSectionGrid,
} from "./LibraryMenuSection";

import Spinner from "./Spinner";
import Stack from "./Stack";

import "./LibraryMenuItems.scss";

import { TextField } from "./TextField";

import { Button } from "./Button";
import { pencilIcon, PlusIcon, SelectionIcon, TrashIcon } from "./icons";

import { useAtom } from "../editor-jotai";

import type { ExcalidrawLibraryIds } from "../data/types";

import type {
  ExcalidrawProps,
  LibraryItem,
  LibraryItems,
  UIAppState,
} from "../types";

// using an odd number of items per batch so the rendering creates an irregular
// pattern which looks more organic
const ITEMS_RENDERED_PER_BATCH = 17;
// when render outputs cached we can render many more items per batch to
// speed it up
const CACHED_ITEMS_RENDERED_PER_BATCH = 64;

type CategoryDialogState =
  | { kind: "create" }
  | { kind: "rename"; category: string }
  | null;

type ConfirmActionState =
  | { kind: "deleteSelected" }
  | { kind: "deleteCategory"; category: string }
  | null;

type LibraryOrPendingItem =
  | LibraryItem
  | { id: null; elements: LibraryItem["elements"] };

export default function LibraryMenuItems({
  isLoading,
  libraryItems,
  onAddToLibrary,
  onInsertLibraryItems,
  pendingElements,
  theme,
  id,
  libraryReturnUrl,
  onSelectItems,
  selectedItems,
}: {
  isLoading: boolean;
  libraryItems: LibraryItems;
  pendingElements: LibraryItem["elements"];
  onInsertLibraryItems: (libraryItems: LibraryItems) => void;
  onAddToLibrary: (elements: LibraryItem["elements"]) => void;
  libraryReturnUrl: ExcalidrawProps["libraryReturnUrl"];
  theme: UIAppState["theme"];
  id: string;
  selectedItems: LibraryItem["id"][];
  onSelectItems: (id: LibraryItem["id"][]) => void;
}) {
  const editorInterface = useEditorInterface();
  const { library } = useApp();
  const setAppState = useExcalidrawSetAppState();
  const { deleteItemsFromLibraryCache, svgCache } = useLibraryCache();
  const { categories: storedCategories, updateCategories } =
    useLibraryCategories();
  const [rawActiveCategory, setActiveCategory] = useAtom(
    activeLibraryCategoryAtom,
  );

  const libraryContainerRef = useRef<HTMLDivElement>(null);
  const scrollPosition = useScrollPosition<HTMLDivElement>(libraryContainerRef);

  // This effect has to be called only on first render, therefore `scrollPosition` isn't in the dependency array
  useEffect(() => {
    if (scrollPosition > 0) {
      libraryContainerRef.current?.scrollTo(0, scrollPosition);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [lastSelectedItem, setLastSelectedItem] = useState<
    LibraryItem["id"] | null
  >(null);

  const [searchInputValue, setSearchInputValue] = useState("");
  const [hoverPreview, setHoverPreview] =
    useState<LibraryHoverPreviewState | null>(null);
  const [categoryDialog, setCategoryDialog] =
    useState<CategoryDialogState>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState>(null);

  const handleHoverStart = useCallback(
    (info: {
      svg: SVGSVGElement | undefined;
      name?: string;
      x: number;
      y: number;
    }) => {
      if (info.svg) {
        setHoverPreview({
          svg: info.svg,
          name: info.name,
          x: info.x,
          y: info.y,
        });
      } else {
        setHoverPreview(null);
      }
    },
    [],
  );
  const handleHoverMove = useCallback((x: number, y: number) => {
    setHoverPreview((prev) => (prev ? { ...prev, x, y } : null));
  }, []);
  const handleHoverEnd = useCallback(() => setHoverPreview(null), []);

  const IS_LIBRARY_EMPTY = !libraryItems.length && !pendingElements.length;

  const IS_SEARCHING = !IS_LIBRARY_EMPTY && !!searchInputValue.trim();

  const personalItems = useMemo(
    () => libraryItems.filter((item) => item.status !== "published"),
    [libraryItems],
  );

  const publishedItems = useMemo(
    () => libraryItems.filter((item) => item.status === "published"),
    [libraryItems],
  );

  const namedCategories = useMemo(
    () => getLibraryCategories(storedCategories, personalItems),
    [storedCategories, personalItems],
  );
  // A category may disappear when its items are deleted or the library is
  // replaced; fall back to showing all categories in that case.
  const activeCategory =
    rawActiveCategory !== null &&
    rawActiveCategory !== UNCATEGORIZED &&
    !namedCategories.includes(rawActiveCategory)
      ? null
      : rawActiveCategory;
  useEffect(() => {
    if (activeCategory !== rawActiveCategory) {
      setActiveCategory(activeCategory);
    }
  }, [activeCategory, rawActiveCategory, setActiveCategory]);
  const hasUncategorized = personalItems.some((item) => !item.category);

  const filteredItems = useMemo(() => {
    const searchQuery = deburr(searchInputValue.trim().toLowerCase());
    if (!searchQuery) {
      return [];
    }

    return libraryItems.filter((item) => {
      const itemName = item.name || "";
      return (
        itemName.trim() && deburr(itemName.toLowerCase()).includes(searchQuery)
      );
    });
  }, [libraryItems, searchInputValue]);

  const unpublishedItems = personalItems;

  const onItemSelectToggle = useCallback(
    (id: LibraryItem["id"], event: React.MouseEvent) => {
      const shouldSelect = !selectedItems.includes(id);
      const orderedItems = [...unpublishedItems, ...publishedItems];
      if (shouldSelect) {
        if (event.shiftKey && lastSelectedItem) {
          const rangeStart = orderedItems.findIndex(
            (item) => item.id === lastSelectedItem,
          );
          const rangeEnd = orderedItems.findIndex((item) => item.id === id);

          if (rangeStart === -1 || rangeEnd === -1) {
            onSelectItems([...selectedItems, id]);
            return;
          }

          const selectedItemsMap = arrayToMap(selectedItems);
          // Support both top-down and bottom-up selection by using min/max
          const minRange = Math.min(rangeStart, rangeEnd);
          const maxRange = Math.max(rangeStart, rangeEnd);
          const nextSelectedIds = orderedItems.reduce(
            (acc: LibraryItem["id"][], item, idx) => {
              if (
                (idx >= minRange && idx <= maxRange) ||
                selectedItemsMap.has(item.id)
              ) {
                acc.push(item.id);
              }
              return acc;
            },
            [],
          );
          onSelectItems(nextSelectedIds);
        } else {
          onSelectItems([...selectedItems, id]);
        }
        setLastSelectedItem(id);
      } else {
        setLastSelectedItem(null);
        onSelectItems(selectedItems.filter((_id) => _id !== id));
      }
    },
    [
      lastSelectedItem,
      onSelectItems,
      publishedItems,
      selectedItems,
      unpublishedItems,
    ],
  );

  useEffect(() => {
    // if selection is removed (e.g. via esc), reset last selected item
    // so that subsequent shift+clicks don't select a large range
    if (!selectedItems.length) {
      setLastSelectedItem(null);
    }
  }, [selectedItems]);

  const getInsertedElements = useCallback(
    (id: string) => {
      let targetElements;
      if (selectedItems.includes(id)) {
        targetElements = libraryItems.filter((item) =>
          selectedItems.includes(item.id),
        );
      } else {
        targetElements = libraryItems.filter((item) => item.id === id);
      }
      return targetElements.map((item) => {
        return {
          ...item,
          // duplicate each library item before inserting on canvas to confine
          // ids and bindings to each library item. See #6465
          elements: duplicateElements({
            type: "everything",
            elements: item.elements,
            randomizeSeed: true,
            preserveFrameChildrenOrder: true,
          }).duplicatedElements,
        };
      });
    },
    [libraryItems, selectedItems],
  );

  const onItemDrag = useCallback(
    (id: LibraryItem["id"], event: React.DragEvent) => {
      // we want to serialize just the ids so the operation is fast and there's
      // no race condition if people drop the library items on canvas too fast
      const data: ExcalidrawLibraryIds = {
        itemIds: selectedItems.includes(id) ? selectedItems : [id],
      };
      event.dataTransfer.setData(
        MIME_TYPES.excalidrawlibIds,
        JSON.stringify(data),
      );
    },
    [selectedItems],
  );

  const isItemSelected = useCallback(
    (id: LibraryItem["id"] | null) => {
      if (!id) {
        return false;
      }
      return selectedItems.includes(id);
    },
    [selectedItems],
  );

  const onAddToLibraryClick = useCallback(() => {
    onAddToLibrary(pendingElements);
  }, [pendingElements, onAddToLibrary]);

  const onItemClick = useCallback(
    (id: LibraryItem["id"] | null) => {
      if (id) {
        onInsertLibraryItems(getInsertedElements(id));
      }
    },
    [getInsertedElements, onInsertLibraryItems],
  );

  const itemsRenderedPerBatch =
    svgCache.size >=
    (filteredItems.length ? filteredItems : libraryItems).length
      ? CACHED_ITEMS_RENDERED_PER_BATCH
      : ITEMS_RENDERED_PER_BATCH;

  const searchInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // focus could be stolen by tab trigger button
    nextAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, []);

  const visibleItems = useMemo(() => {
    if (IS_SEARCHING) {
      return filteredItems;
    }
    if (activeCategory === null) {
      return libraryItems;
    }
    return personalItems.filter(
      (item) => (item.category || UNCATEGORIZED) === activeCategory,
    );
  }, [
    IS_SEARCHING,
    activeCategory,
    filteredItems,
    libraryItems,
    personalItems,
  ]);

  const visibleIds = useMemo(
    () => visibleItems.map((item) => item.id),
    [visibleItems],
  );
  const allVisibleSelected =
    visibleIds.length > 0 &&
    visibleIds.every((id) => selectedItems.includes(id));

  const selectAllVisible = useCallback(() => {
    onSelectItems(visibleIds);
  }, [onSelectItems, visibleIds]);

  const toggleSelectAllVisible = useCallback(() => {
    if (allVisibleSelected) {
      onSelectItems([]);
    } else {
      onSelectItems(visibleIds);
    }
  }, [allVisibleSelected, onSelectItems, visibleIds]);

  const removeSelectedItems = useCallback(() => {
    library
      .setLibrary(
        libraryItems.filter((item) => !selectedItems.includes(item.id)),
      )
      .catch(() => {
        setAppState({ errorMessage: t("alerts.errorRemovingFromLibrary") });
      });
    deleteItemsFromLibraryCache(selectedItems);
    onSelectItems([]);
  }, [
    library,
    deleteItemsFromLibraryCache,
    libraryItems,
    onSelectItems,
    selectedItems,
    setAppState,
  ]);

  const deleteCategory = useCallback(
    (category: string) => {
      const removedIds = libraryItems
        .filter((item) => item.category === category)
        .map((item) => item.id);
      library
        .setLibrary(libraryItems.filter((item) => item.category !== category))
        .catch(() => {
          setAppState({ errorMessage: t("alerts.errorRemovingFromLibrary") });
        });
      deleteItemsFromLibraryCache(removedIds);
      onSelectItems(selectedItems.filter((id) => !removedIds.includes(id)));
      updateCategories(storedCategories.filter((c) => c !== category));
      if (activeCategory === category) {
        setActiveCategory(null);
      }
    },
    [
      activeCategory,
      deleteItemsFromLibraryCache,
      libraryItems,
      onSelectItems,
      selectedItems,
      setActiveCategory,
      setAppState,
      storedCategories,
      updateCategories,
    ],
  );

  const confirmCategoryDialog = useCallback(
    (target: string) => {
      if (!categoryDialog) {
        return;
      }
      const normalized = target.trim();
      if (categoryDialog.kind === "create") {
        if (!normalized) {
          setActiveCategory(UNCATEGORIZED);
        } else if (!namedCategories.includes(normalized)) {
          updateCategories([...storedCategories, normalized]);
        }
        setActiveCategory(normalized || UNCATEGORIZED);
      } else {
        const oldCategory = categoryDialog.category;
        if (
          !normalized ||
          normalized === oldCategory ||
          namedCategories.includes(normalized)
        ) {
          setCategoryDialog(null);
          return;
        }
        updateCategories([
          ...storedCategories.filter((c) => c !== oldCategory),
          normalized,
        ]);
        library
          .setLibrary(
            libraryItems.map((item) =>
              item.category === oldCategory
                ? { ...item, category: normalized }
                : item,
            ),
          )
          .catch(() => {
            setAppState({ errorMessage: t("alerts.errorAddingToLibrary") });
          });
        setActiveCategory(normalized);
      }
      setCategoryDialog(null);
    },
    [
      categoryDialog,
      libraryItems,
      namedCategories,
      setActiveCategory,
      setAppState,
      storedCategories,
      updateCategories,
    ],
  );

  const renderSection = (
    items: readonly LibraryOrPendingItem[],
    options?: { key?: string; showNames?: boolean },
  ) => (
    <LibraryMenuSectionGrid key={options?.key} showNames={options?.showNames}>
      <LibraryMenuSection
        itemsRenderedPerBatch={itemsRenderedPerBatch}
        items={items}
        onItemSelectToggle={onItemSelectToggle}
        onItemDrag={onItemDrag}
        onClick={onItemClick}
        isItemSelected={isItemSelected}
        svgCache={svgCache}
        showNames={options?.showNames}
        onHoverStart={handleHoverStart}
        onHoverMove={handleHoverMove}
        onHoverEnd={handleHoverEnd}
      />
    </LibraryMenuSectionGrid>
  );

  const renderCategoryHeader = (
    category: string,
    items: LibraryItems,
    deletable: boolean,
  ) => (
    <div className="library-category-header" key={`header-${category}`}>
      <span className="library-category-header__title">
        {category || t("library.category.uncategorized")}
      </span>
      <span className="library-category-header__count">{items.length}</span>
      <div className="library-category-header__actions">
        {items.length > 0 && (
          <button
            type="button"
            className="library-category-header__btn"
            title={t("library.category.selectAll")}
            aria-label={t("library.category.selectAll")}
            onClick={() =>
              onSelectItems(
                items.every((item) => selectedItems.includes(item.id))
                  ? selectedItems.filter(
                      (id) => !items.some((item) => item.id === id),
                    )
                  : [
                      ...new Set([
                        ...selectedItems,
                        ...items.map((item) => item.id),
                      ]),
                    ],
              )
            }
          >
            {SelectionIcon}
          </button>
        )}
        {deletable && (
          <>
            <button
              type="button"
              className="library-category-header__btn"
              title={t("library.category.rename")}
              aria-label={t("library.category.rename")}
              onClick={() => setCategoryDialog({ kind: "rename", category })}
            >
              {pencilIcon}
            </button>
            <button
              type="button"
              className="library-category-header__btn library-category-header__btn--danger"
              title={t("library.category.deleteCategory")}
              aria-label={t("library.category.deleteCategory")}
              onClick={() =>
                setConfirmAction({ kind: "deleteCategory", category })
              }
            >
              {TrashIcon}
            </button>
          </>
        )}
      </div>
    </div>
  );

  const categoryGroups = useMemo(() => {
    const groups: {
      category: string;
      items: LibraryItems;
      deletable: boolean;
    }[] = [];
    const uncategorized = personalItems.filter((item) => !item.category);
    if (hasUncategorized || !namedCategories.length) {
      groups.push({
        category: UNCATEGORIZED,
        items: uncategorized,
        deletable: false,
      });
    }
    for (const category of namedCategories) {
      groups.push({
        category,
        items: personalItems.filter((item) => item.category === category),
        deletable: true,
      });
    }
    return groups;
  }, [hasUncategorized, namedCategories, personalItems]);

  const showCategoryBar =
    !IS_SEARCHING && (!IS_LIBRARY_EMPTY || namedCategories.length > 0);

  const JSX_whenNotSearching = !IS_SEARCHING && (
    <>
      {showCategoryBar && (
        <div className="library-category-bar">
          <div className="library-category-bar__tabs">
            <button
              type="button"
              className={clsx("library-category-tab", {
                "library-category-tab--active": activeCategory === null,
              })}
              onClick={() => setActiveCategory(null)}
            >
              {t("library.category.all")}
            </button>
            {categoryGroups
              .filter((group) => group.deletable || group.items.length > 0)
              .map((group) => (
                <button
                  key={group.category}
                  type="button"
                  className={clsx("library-category-tab", {
                    "library-category-tab--active":
                      activeCategory === group.category,
                  })}
                  onClick={() => setActiveCategory(group.category)}
                >
                  {group.category || t("library.category.uncategorized")}
                </button>
              ))}
            <button
              type="button"
              className="library-category-tab library-category-tab--add"
              title={t("library.category.create")}
              aria-label={t("library.category.create")}
              onClick={() => setCategoryDialog({ kind: "create" })}
            >
              {PlusIcon}
            </button>
          </div>
          <div className="library-category-bar__actions">
            {selectedItems.length > 0 && (
              <button
                type="button"
                className="library-category-header__btn library-category-header__btn--danger"
                title={t("library.category.deleteSelected")}
                aria-label={t("library.category.deleteSelected")}
                onClick={() => setConfirmAction({ kind: "deleteSelected" })}
              >
                {TrashIcon}
                <span>{selectedItems.length}</span>
              </button>
            )}
            {visibleIds.length > 0 && (
              <button
                type="button"
                className="library-category-header__btn"
                title={
                  allVisibleSelected
                    ? t("library.category.deselectAll")
                    : t("library.category.selectAll")
                }
                aria-label={
                  allVisibleSelected
                    ? t("library.category.deselectAll")
                    : t("library.category.selectAll")
                }
                onClick={toggleSelectAllVisible}
              >
                {SelectionIcon}
              </button>
            )}
          </div>
        </div>
      )}

      {!IS_LIBRARY_EMPTY && (
        <div className="library-menu-items-container__header">
          {activeCategory === null
            ? t("labels.personalLib")
            : activeCategory || t("library.category.uncategorized")}
        </div>
      )}
      {!pendingElements.length && !unpublishedItems.length ? (
        <div className="library-menu-items__no-items">
          {!publishedItems.length && (
            <div className="library-menu-items__no-items__label">
              {t("library.noItems")}
            </div>
          )}
          <div className="library-menu-items__no-items__hint">
            {publishedItems.length > 0
              ? t("library.hint_emptyPrivateLibrary")
              : t("library.hint_emptyLibrary")}
          </div>
        </div>
      ) : activeCategory === null ? (
        <>
          {pendingElements.length > 0 &&
            renderSection([{ id: null, elements: pendingElements }], {
              key: "pending",
            })}
          {categoryGroups.map((group) => (
            <React.Fragment key={`group-${group.category}`}>
              {renderCategoryHeader(
                group.category,
                group.items,
                group.deletable,
              )}
              {group.items.length > 0 ? (
                renderSection(group.items, { key: `items-${group.category}` })
              ) : (
                <div className="library-category-empty">
                  {t("library.category.empty")}
                </div>
              )}
            </React.Fragment>
          ))}
        </>
      ) : (
        <>
          {renderCategoryHeader(
            activeCategory,
            visibleItems as LibraryItems,
            activeCategory !== UNCATEGORIZED,
          )}
          {activeCategory === UNCATEGORIZED &&
            pendingElements.length > 0 &&
            renderSection([{ id: null, elements: pendingElements }], {
              key: "pending",
            })}
          {visibleItems.length > 0 ? (
            renderSection(visibleItems as LibraryItems, {
              key: `category-${activeCategory}`,
            })
          ) : (
            <div className="library-category-empty">
              {t("library.category.empty")}
            </div>
          )}
        </>
      )}

      {activeCategory === null && publishedItems.length > 0 && (
        <>
          <div
            className="library-menu-items-container__header"
            style={{ marginTop: "0.75rem" }}
          >
            {t("labels.excalidrawLib")}
          </div>
          {renderSection(publishedItems, { key: "published" })}
        </>
      )}
    </>
  );

  const JSX_whenSearching = IS_SEARCHING && (
    <>
      <div className="library-menu-items-container__header">
        {t("library.search.heading")}
        {!isLoading && (
          <div
            className="library-menu-items-container__header__hint"
            style={{ cursor: "pointer" }}
            onPointerDown={(e) => e.preventDefault()}
            onClick={(event) => {
              setSearchInputValue("");
            }}
          >
            <kbd>esc</kbd> to clear
          </div>
        )}
      </div>
      {filteredItems.length > 0 ? (
        renderSection(filteredItems, { key: "search", showNames: true })
      ) : (
        <div className="library-menu-items__no-items">
          <div className="library-menu-items__no-items__hint">
            {t("library.search.noResults")}
          </div>
          <Button
            onPointerDown={(e) => e.preventDefault()}
            onSelect={() => {
              setSearchInputValue("");
            }}
            style={{ width: "auto", marginTop: "1rem" }}
          >
            {t("library.search.clearSearch")}
          </Button>
        </div>
      )}
    </>
  );

  return (
    <div
      className="library-menu-items-container"
      style={
        pendingElements.length ||
        unpublishedItems.length ||
        publishedItems.length
          ? { justifyContent: "flex-start" }
          : { borderBottom: 0 }
      }
    >
      <div className="library-menu-items-header">
        {!IS_LIBRARY_EMPTY && (
          <TextField
            ref={searchInputRef}
            type="search"
            className={clsx("library-menu-items-container__search", {
              hideCancelButton: editorInterface.formFactor !== "phone",
            })}
            placeholder={t("library.search.inputPlaceholder")}
            value={searchInputValue}
            onChange={(value) => setSearchInputValue(value)}
            onKeyDown={(event) => {
              // clear the search ourselves and stop the event, or the
              // sidebar's Escape listener closes an undocked sidebar
              if (event.key === KEYS.ESCAPE && searchInputValue) {
                event.preventDefault();
                event.stopPropagation();
                setSearchInputValue("");
              }
            }}
          />
        )}
        <LibraryDropdownMenu
          selectedItems={selectedItems}
          onSelectItems={onSelectItems}
          onSelectAll={selectAllVisible}
          onCreateCategory={() => setCategoryDialog({ kind: "create" })}
          activeCategory={activeCategory || null}
          onDeleteCategory={
            activeCategory
              ? () =>
                  setConfirmAction({
                    kind: "deleteCategory",
                    category: activeCategory,
                  })
              : undefined
          }
          className="library-menu-dropdown-container--in-heading"
        />
      </div>
      <Stack.Col
        className="library-menu-items-container__items"
        align="start"
        gap={1}
        style={{
          flex: publishedItems.length > 0 ? 1 : "0 1 auto",
          margin: IS_LIBRARY_EMPTY ? "auto" : 0,
        }}
        ref={libraryContainerRef}
      >
        {isLoading && (
          <div
            style={{
              position: "absolute",
              top: "var(--container-padding-y)",
              right: "var(--container-padding-x)",
              transform: "translateY(50%)",
            }}
          >
            <Spinner />
          </div>
        )}

        {JSX_whenNotSearching}
        {JSX_whenSearching}

        {IS_LIBRARY_EMPTY && (
          <LibraryMenuControlButtons
            style={{ padding: "16px 0", width: "100%" }}
            id={id}
            libraryReturnUrl={libraryReturnUrl}
            theme={theme}
          />
        )}
      </Stack.Col>

      <LibraryHoverPreview preview={hoverPreview} />

      {categoryDialog && (
        <LibraryCategoryDialog
          title={
            categoryDialog.kind === "create"
              ? t("library.category.createTitle")
              : t("library.category.renameTitle")
          }
          label={t("library.category.targetLabel")}
          categories={namedCategories}
          initialCategory={
            categoryDialog.kind === "rename" ? categoryDialog.category : ""
          }
          confirmLabel={
            categoryDialog.kind === "create"
              ? t("library.category.create")
              : t("library.category.save")
          }
          onConfirm={confirmCategoryDialog}
          onClose={() => setCategoryDialog(null)}
        />
      )}
      {confirmAction && (
        <ConfirmDialog
          title={
            confirmAction.kind === "deleteSelected"
              ? t("confirmDialog.removeItemsFromLib")
              : t("library.category.deleteCategory")
          }
          onConfirm={() => {
            if (confirmAction.kind === "deleteSelected") {
              removeSelectedItems();
            } else {
              deleteCategory(confirmAction.category);
            }
            setConfirmAction(null);
          }}
          onCancel={() => setConfirmAction(null)}
        >
          <p>
            {confirmAction.kind === "deleteSelected"
              ? t("alerts.removeItemsFromsLibrary", {
                  count: selectedItems.length,
                })
              : t("library.category.confirmDeleteCategory", {
                  category: confirmAction.category,
                })}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
