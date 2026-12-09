"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { getJsonOrError } from "@/lib/utils";
import {
  HelpCircle,
  Plus,
  Trash2,
  Edit2,
  Loader2,
  Settings,
  BookOpen,
} from "lucide-react";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MultiSelectCombobox } from "@/components/ui/multi-select-combobox";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { OfferingsConfigTabs } from "@/components/dashboard/offerings-config-tabs";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";

type QuestionRow = {
  id: string;
  fieldLabel: string;
  fieldType:
    | "short_answer"
    | "long_answer"
    | "number"
    | "single_select"
    | "multi_select"
    | "date"
    | "time"
    | "url"
    | "star_rating";
  options: string[] | null;
  allowOther: boolean;
  createdAt: string | null;
};

type SubCategoryRow = {
  id: string;
  name: string;
};

type LinkedQuestionRow = {
  id: string; // formQuestion.id
  fieldLabel: string;
  fieldType: string;
  isRequired: boolean;
  sortOrder: number;
};

function FormBuilderDashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Active build context: Tab (library vs mapping)
  const activeTab = searchParams.get("tab") || "library";
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";

  const pushParams = useCallback(
    (params: URLSearchParams, replace = false) => {
      const url = `${pathname}?${params.toString()}`;
      if (replace) router.replace(url);
      else router.push(url);
    },
    [pathname, router],
  );

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;
    if (!params.has("tab")) {
      params.set("tab", "library");
      changed = true;
    }
    if (!params.has("page")) {
      params.set("page", "1");
      changed = true;
    }
    if (!params.has("limit")) {
      params.set("limit", String(DEFAULT_PAGE_LIMIT));
      changed = true;
    }
    if (changed) {
      pushParams(params, true);
    }
  }, [searchParams, pushParams]);

  const isInitialLoadRef = React.useRef(true);

  // Data states
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [allQuestions, setAllQuestions] = useState<QuestionRow[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategoryRow[]>([]);
  const [linkedQuestions, setLinkedQuestions] = useState<LinkedQuestionRow[]>(
    [],
  );

  // Selected subcategory from URL
  const subCategoryParam = searchParams.get("subCategory") || "";
  const activeSubCategory =
    subCategories.find((s) => s.name === subCategoryParam) || subCategories[0];
  const selectedSubId = activeSubCategory?.id || "";

  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [loadingLinked, setLoadingLinked] = useState(false);

  const [libPagination, setLibPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  const [linkedPagination, setLinkedPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  // URL based filter values
  const searchQuery = searchParams.get("search") || "";
  const fieldTypesQuery = searchParams.get("fieldTypes") || "";

  // Local state buffers for filters (non-auto-applying)
  const [tempSearch, setTempSearch] = useState(searchQuery);
  const [tempFieldTypes, setTempFieldTypes] = useState<string[]>(
    fieldTypesQuery ? fieldTypesQuery.split(",") : [],
  );

  // Sync temp states if URL params change externally (e.g. on tab change)
  useEffect(() => {
    setTempSearch(searchQuery);
    setTempFieldTypes(fieldTypesQuery ? fieldTypesQuery.split(",") : []);
  }, [searchQuery, fieldTypesQuery]);

  const handleApplyFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    if (tempSearch) {
      params.set("search", tempSearch);
    } else {
      params.delete("search");
    }
    if (tempFieldTypes.length > 0) {
      params.set("fieldTypes", tempFieldTypes.join(","));
    } else {
      params.delete("fieldTypes");
    }
    params.set("page", "1"); // Reset pagination
    pushParams(params);
  };

  const handleClearFilters = () => {
    setTempSearch("");
    setTempFieldTypes([]);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("search");
    params.delete("fieldTypes");
    params.set("page", "1");
    pushParams(params);
  };

  // Modal control states (Library Questions)
  const [libModalOpen, setLibModalOpen] = useState(false);
  const [editingLib, setEditingLib] = useState<QuestionRow | null>(null);
  const [libFormData, setLibFormData] = useState({
    fieldLabel: "",
    fieldType: "short_answer" as any,
    optionsRaw: "",
    allowOther: false,
  });
  const [libFormLoading, setLibFormLoading] = useState(false);
  const [deleteLibId, setDeleteLibId] = useState<string | null>(null);
  const [blockedDeleteReason, setBlockedDeleteReason] = useState<string | null>(null);

  // Link Question state
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkFormData, setLinkFormData] = useState({
    questionId: "",
    isRequired: true,
    sortOrder: 10,
  });
  const [linkLoading, setLinkLoading] = useState(false);
  const [unlinkConfirmId, setUnlinkConfirmId] = useState<string | null>(null);

  // Edit Link Question state
  const [editLinkModalOpen, setEditLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<LinkedQuestionRow | null>(
    null,
  );
  const [editLinkFormData, setEditLinkFormData] = useState({
    isRequired: true,
    sortOrder: 10,
  });
  const [editLinkLoading, setEditLinkLoading] = useState(false);

  // Initial load refs to prevent flickering
  const isInitialLoadLinkedRef = React.useRef(true);

  // Fetch Reusable Questions Library (Paginated for Library Tab)
  const fetchLibrary = useCallback(async () => {
    if (activeTab !== "library") {
      setLoadingLibrary(false);
      return;
    }
    if (isInitialLoadRef.current) {
      setLoadingLibrary(true);
      isInitialLoadRef.current = false;
    }
    try {
      const res = await fetch(
        `/api/questions?page=${page}&limit=${limit}&search=${encodeURIComponent(searchQuery)}&fieldTypes=${encodeURIComponent(fieldTypesQuery)}`,
      );
      if (!res.ok) throw new Error("Failed to load questions");
      const json = await res.json();
      setQuestions(json.data);
      setLibPagination(json.pagination);
    } catch (err) {
      console.error(err);
      toast.error("Error loading questions library");
    } finally {
      setLoadingLibrary(false);
    }
  }, [activeTab, page, limit, searchQuery, fieldTypesQuery]);

  // Fetch all Reusable Questions (Unpaginated for Mapping selector list)
  const fetchAllQuestions = useCallback(async () => {
    try {
      const res = await fetch("/api/questions?page=1&limit=1000");
      if (!res.ok) throw new Error();
      const json = await res.json();
      setAllQuestions(json.data);
    } catch (err) {
      console.error("Error loading all questions", err);
    }
  }, []);

  // Fetch Sub-categories (offerings) for mapping dropdown
  const fetchSubCategories = async () => {
    try {
      const res = await fetch("/api/sub-categories?page=1&limit=100");
      if (res.ok) {
        const json = await res.json();
        setSubCategories(json.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Fetch linked questions for selected Sub-category (Paginated)
  const fetchLinkedQuestions = useCallback(async () => {
    if (!selectedSubId) return;
    if (isInitialLoadLinkedRef.current) {
      setLoadingLinked(true);
      isInitialLoadLinkedRef.current = false;
    }
    try {
      const res = await fetch(
        `/api/sub-categories/${selectedSubId}/questions?page=${page}&limit=${limit}&search=${encodeURIComponent(searchQuery)}&fieldTypes=${encodeURIComponent(fieldTypesQuery)}`,
      );
      if (!res.ok) throw new Error("Failed to load linked questionnaire");
      const json = await res.json();
      setLinkedQuestions(json.data);
      setLinkedPagination(json.pagination);
    } catch (err) {
      console.error(err);
      toast.error("Error loading sub-category questionnaire");
    } finally {
      setLoadingLinked(false);
    }
  }, [selectedSubId, page, limit, searchQuery, fieldTypesQuery]);

  useEffect(() => {
    fetchLibrary();
  }, [fetchLibrary]);

  useEffect(() => {
    if (activeTab === "mapping") {
      fetchAllQuestions();
    }
  }, [activeTab, fetchAllQuestions]);

  useEffect(() => {
    fetchSubCategories();
  }, []);

  useEffect(() => {
    if (activeTab === "mapping" && subCategories.length > 0) {
      const params = new URLSearchParams(searchParams.toString());
      if (!params.has("subCategory")) {
        params.set("subCategory", subCategories[0].name);
        pushParams(params, true);
      }
    }
  }, [activeTab, subCategories, searchParams, pushParams]);

  useEffect(() => {
    isInitialLoadLinkedRef.current = true;
    fetchLinkedQuestions();
  }, [selectedSubId, fetchLinkedQuestions]);

  // Real-time updates
  useRealtime(["form_questions"], () => {
    fetchLibrary();
    if (activeTab === "mapping") {
      fetchAllQuestions();
    }
  });
  useRealtime(["sub_category_questions"], fetchLinkedQuestions);

  // Tab switch
  const handleTabChange = (tab: "library" | "mapping") => {
    isInitialLoadRef.current = true;
    isInitialLoadLinkedRef.current = true;
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    params.set("page", "1");
    params.delete("search");
    params.delete("fieldTypes");
    pushParams(params);
  };

  // Sub-category switch
  const handleSubCategoryChange = (subId: string) => {
    const subObj = subCategories.find((s) => s.id === subId);
    if (!subObj) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("subCategory", subObj.name);
    // Reset page parameters since it is a new subcategory layout
    params.set("page", "1");
    pushParams(params);
  };

  // Submit library question
  const handleLibSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLibFormLoading(true);

    const options = ["single_select", "multi_select"].includes(
      libFormData.fieldType,
    )
      ? libFormData.optionsRaw
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean)
      : null;

    const payload = {
      fieldLabel: libFormData.fieldLabel,
      fieldType: libFormData.fieldType,
      options,
      allowOther: libFormData.allowOther,
    };

    try {
      const url = editingLib
        ? `/api/questions/${editingLib.id}`
        : "/api/questions";
      const method = editingLib ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Failed to save question to library");
      toast.success(
        editingLib
          ? "Question updated in library"
          : "Question created successfully",
      );
      setLibModalOpen(false);
      fetchLibrary();
    } catch (err: any) {
      toast.error(err.message || "An error occurred");
    } finally {
      setLibFormLoading(false);
    }
  };

  const handleConfirmDeleteLib = async () => {
    if (!deleteLibId) return;
    try {
      const res = await fetch(`/api/questions/${deleteLibId}`, {
        method: "DELETE",
      });
      const data = await getJsonOrError(res, "Failed to delete question");
      toast.success("Question deleted successfully");
      fetchLibrary();
    } catch (err: any) {
      if (err.message && err.message.includes("dependency_conflict")) {
        setBlockedDeleteReason("This question cannot be deleted because it is still linked to active offering forms. Please unlink this question from all offerings before deleting it permanently.");
      } else {
        toast.error(err.message || "An error occurred");
      }
    } finally {
      setDeleteLibId(null);
    }
  };

  // Link Question to Offering submit
  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubId || !linkFormData.questionId) return;
    setLinkLoading(true);

    try {
      const res = await fetch(
        `/api/sub-categories/${selectedSubId}/questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionId: linkFormData.questionId,
            isRequired: linkFormData.isRequired,
            sortOrder: linkFormData.sortOrder,
          }),
        },
      );

      if (!res.ok)
        throw new Error("Failed to link question to this offering form");
      toast.success("Question linked successfully");
      setLinkModalOpen(false);
      fetchLinkedQuestions();
    } catch (err: any) {
      toast.error(err.message || "An error occurred");
    } finally {
      setLinkLoading(false);
    }
  };

  // Unlink Question from offering
  const handleConfirmUnlink = async () => {
    if (!selectedSubId || !unlinkConfirmId) return;
    try {
      const res = await fetch(
        `/api/sub-categories/${selectedSubId}/questions/${unlinkConfirmId}`,
        {
          method: "DELETE",
        },
      );
      if (!res.ok) throw new Error("Failed to unlink question");
      toast.success("Question unlinked successfully");
      fetchLinkedQuestions();
    } catch (err: any) {
      toast.error(err.message || "An error occurred");
    } finally {
      setUnlinkConfirmId(null);
    }
  };

  // Open Link Question Editor
  const handleOpenEditLink = (lq: LinkedQuestionRow) => {
    setEditingLink(lq);
    setEditLinkFormData({
      isRequired: lq.isRequired,
      sortOrder: lq.sortOrder,
    });
    setEditLinkModalOpen(true);
  };

  // Submit Link Question edits
  const handleEditLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubId || !editingLink) return;
    setEditLinkLoading(true);

    try {
      const res = await fetch(
        `/api/sub-categories/${selectedSubId}/questions/${editingLink.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(editLinkFormData),
        },
      );

      if (!res.ok) throw new Error("Failed to update link settings");
      toast.success("Question mapping updated successfully");
      setEditLinkModalOpen(false);
      fetchLinkedQuestions();
    } catch (err: any) {
      toast.error(err.message || "An error occurred");
    } finally {
      setEditLinkLoading(false);
    }
  };

  const showOptionsField = ["single_select", "multi_select"].includes(
    libFormData.fieldType,
  );

  const formatTypeLabel = (t: string) => t.replace("_", " ");

  const openEditLib = (q: QuestionRow) => {
    setEditingLib(q);
    setLibFormData({
      fieldLabel: q.fieldLabel,
      fieldType: q.fieldType,
      optionsRaw: Array.isArray(q.options) ? q.options.join(", ") : "",
      allowOther: q.allowOther,
    });
    setLibModalOpen(true);
  };

  const filterBar = (searchPlaceholder: string) => (
    <Card className="gap-0 p-3 sm:p-4">
      <form
        className="flex flex-col gap-3 md:flex-row md:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          handleApplyFilters();
        }}
      >
        <div className="flex-1">
          <Input
            search
            aria-label="Search label"
            placeholder={searchPlaceholder}
            value={tempSearch}
            onChange={(e) => setTempSearch(e.target.value)}
            className="w-full"
          />
        </div>
        <div className="w-full md:w-64">
          <MultiSelectCombobox
            options={[
              "short_answer",
              "long_answer",
              "number",
              "single_select",
              "multi_select",
              "star_rating",
              "date",
              "time",
              "url",
            ]}
            selectedValues={tempFieldTypes}
            onSelectionChange={setTempFieldTypes}
            placeholder="Select formats..."
            formatOptionLabel={(opt) =>
              opt
                .split("_")
                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(" ")
            }
            width="w-full"
          />
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={handleClearFilters}
            className="flex-1 md:flex-none"
          >
            Clear
          </Button>
          <Button type="submit" className="flex-1 md:flex-none">
            Apply
          </Button>
        </div>
      </form>
    </Card>
  );

  const libActions = (q: QuestionRow) => (
    <div className="inline-flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => openEditLib(q)}
        aria-label="Edit question"
        title="Edit question"
      >
        <Edit2 />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setDeleteLibId(q.id)}
        aria-label="Delete question"
        title="Delete question"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 />
      </Button>
    </div>
  );

  const linkActions = (lq: LinkedQuestionRow) => (
    <div className="inline-flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => handleOpenEditLink(lq)}
        aria-label="Edit mapping settings"
        title="Edit mapping settings"
      >
        <Edit2 />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setUnlinkConfirmId(lq.id)}
        aria-label="Unlink question"
        title="Unlink question"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 />
      </Button>
    </div>
  );

  const optionsText = (q: QuestionRow) =>
    Array.isArray(q.options) && q.options.length > 0 ? (
      <span>
        {q.options.join(", ")} {q.allowOther && "(allow other)"}
      </span>
    ) : (
      <span className="italic">N/A</span>
    );

  return (
    <div className="w-full">
      <PageHeader
        title="Form Questionnaires Builder"
        description="Configure the reusable questions pool and link questionnaires to sub-category offerings."
      />
      <OfferingsConfigTabs />

      <Tabs
        value={activeTab}
        onValueChange={(v) => handleTabChange(v as "library" | "mapping")}
        className="mb-4"
      >
        <TabsList className="h-auto max-w-full flex-wrap justify-start">
          <TabsTrigger value="library">Reusable Questions Pool (Library)</TabsTrigger>
          <TabsTrigger value="mapping">Offering Questionnaires Linker</TabsTrigger>
        </TabsList>
      </Tabs>

      {activeTab === "library" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#1c1f4a]">
              <BookOpen className="size-4 text-[#b86a16]" /> Questions Library
            </h2>
            <Button
              onClick={() => {
                setEditingLib(null);
                setLibFormData({
                  fieldLabel: "",
                  fieldType: "short_answer",
                  optionsRaw: "",
                  allowOther: false,
                });
                setLibModalOpen(true);
              }}
              className="w-full sm:w-auto"
            >
              <Plus /> Create Question
            </Button>
          </div>

          {filterBar("Search questions...")}

          {loadingLibrary ? (
            <PageLoader rows={5} />
          ) : questions.length === 0 ? (
            <Card>
              <EmptyState
                icon={HelpCircle}
                title="Questions pool is empty"
                description="Click Create Question above to populate reusable fields."
              />
            </Card>
          ) : (
            <div className="space-y-4">
              <TablePaginationFooter pagination={libPagination} variant="top" />

              <Card className="hidden gap-0 overflow-hidden py-0 md:block">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="px-4">Field Label</TableHead>
                      <TableHead>Input Format Type</TableHead>
                      <TableHead>Select options list</TableHead>
                      <TableHead className="pr-4 text-right">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {questions.map((q) => (
                      <TableRow key={q.id}>
                        <TableCell className="whitespace-normal break-words px-4 py-3 text-sm font-medium">
                          {q.fieldLabel}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="uppercase">
                            {formatTypeLabel(q.fieldType)}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[250px] truncate text-sm text-muted-foreground">
                          {optionsText(q)}
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          {libActions(q)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

              <div className="grid gap-3 md:hidden">
                {questions.map((q) => (
                  <Card key={q.id} className="gap-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words text-sm font-medium">
                        {q.fieldLabel}
                      </p>
                      {libActions(q)}
                    </div>
                    <div>
                      <Badge variant="outline" className="uppercase">
                        {formatTypeLabel(q.fieldType)}
                      </Badge>
                    </div>
                    <p className="break-words text-xs text-muted-foreground">
                      {optionsText(q)}
                    </p>
                  </Card>
                ))}
              </div>

              <TablePaginationFooter pagination={libPagination} variant="bottom" />
            </div>
          )}
        </div>
      )}

      {activeTab === "mapping" && (
        <div className="space-y-4">
          <Card className="gap-0 p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full flex-1 space-y-1.5 sm:w-auto">
                <Label>Select Offering Sub-Category</Label>
                <Select
                  value={selectedSubId}
                  onValueChange={handleSubCategoryChange}
                >
                  <SelectTrigger className="h-auto min-h-9 w-full whitespace-normal text-left sm:w-[320px] [&>span]:line-clamp-none [&>span]:block [&>span]:w-full">
                    <SelectValue placeholder="Select offering..." />
                  </SelectTrigger>
                  <SelectContent>
                    {subCategories.map((sub) => (
                      <SelectItem
                        key={sub.id}
                        value={sub.id}
                        className="whitespace-normal break-words py-2"
                      >
                        {sub.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedSubId && (
                <Button
                  onClick={() => {
                    const maxOrder =
                      linkedQuestions.length > 0
                        ? Math.max(...linkedQuestions.map((q) => q.sortOrder))
                        : 0;
                    setLinkFormData({
                      questionId: "",
                      isRequired: true,
                      sortOrder: maxOrder + 10,
                    });
                    setLinkModalOpen(true);
                  }}
                  className="w-full shrink-0 sm:w-auto"
                >
                  <Plus /> Add Question to Form
                </Button>
              )}
            </div>
          </Card>

          {selectedSubId && filterBar("Search linked questions...")}

          {selectedSubId && (
            <div className="space-y-4">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold text-[#1c1f4a]">
                <Settings className="size-4 text-[#b86a16]" />
                Form Questions Sequence &amp; Requirements
              </h3>

              {loadingLinked ? (
                <PageLoader rows={4} />
              ) : linkedQuestions.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={HelpCircle}
                    title="No linked questions"
                    description="This form has no linked questions. It will only collect standard credentials (Name, Email, Phone)."
                  />
                </Card>
              ) : (
                <div className="space-y-4">
                  <TablePaginationFooter
                    pagination={linkedPagination}
                    variant="top"
                  />

                  <Card className="hidden gap-0 overflow-hidden py-0 md:block">
                    <Table>
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          <TableHead className="px-4">Field Label</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Is Required?</TableHead>
                          <TableHead>Layout Order Weight</TableHead>
                          <TableHead className="pr-4 text-right">
                            <span className="sr-only">Actions</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {linkedQuestions.map((lq) => (
                          <TableRow key={lq.id}>
                            <TableCell className="max-w-[400px] whitespace-normal break-words px-4 py-3 text-sm font-medium">
                              {lq.fieldLabel}
                            </TableCell>
                            <TableCell className="text-xs uppercase text-muted-foreground">
                              {formatTypeLabel(lq.fieldType)}
                            </TableCell>
                            <TableCell>
                              <StatusBadge tone={lq.isRequired ? "danger" : "neutral"}>
                                {lq.isRequired ? "Required" : "Optional"}
                              </StatusBadge>
                            </TableCell>
                            <TableCell className="font-mono text-sm">
                              {lq.sortOrder}
                            </TableCell>
                            <TableCell className="pr-4 text-right">
                              {linkActions(lq)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Card>

                  <div className="grid gap-3 md:hidden">
                    {linkedQuestions.map((lq) => (
                      <Card key={lq.id} className="gap-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 break-words text-sm font-medium">
                            {lq.fieldLabel}
                          </p>
                          {linkActions(lq)}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs uppercase text-muted-foreground">
                            {formatTypeLabel(lq.fieldType)}
                          </span>
                          <StatusBadge tone={lq.isRequired ? "danger" : "neutral"}>
                            {lq.isRequired ? "Required" : "Optional"}
                          </StatusBadge>
                          <span className="text-xs text-muted-foreground">
                            Order: <span className="font-mono">{lq.sortOrder}</span>
                          </span>
                        </div>
                      </Card>
                    ))}
                  </div>

                  <TablePaginationFooter
                    pagination={linkedPagination}
                    variant="bottom"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <Dialog open={libModalOpen} onOpenChange={setLibModalOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>
              {editingLib ? "Edit Question Pool details" : "Add Library Question"}
            </DialogTitle>
            <DialogDescription>
              Reusable question that can be linked to any offering form.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleLibSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="lib-label">Question Field Label / Text</Label>
              <Input
                id="lib-label"
                value={libFormData.fieldLabel}
                onChange={(e) =>
                  setLibFormData({ ...libFormData, fieldLabel: e.target.value })
                }
                placeholder="e.g. Do you have any chronic spinal injuries?"
                required
                disabled={libFormLoading}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Answer Format Type</Label>
              <Select
                value={libFormData.fieldType}
                onValueChange={(val) =>
                  setLibFormData({ ...libFormData, fieldType: val as any })
                }
                disabled={libFormLoading}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="short_answer">Short Text Answer</SelectItem>
                  <SelectItem value="long_answer">Paragraph/Long Answer</SelectItem>
                  <SelectItem value="number">Number input</SelectItem>
                  <SelectItem value="single_select">
                    Single Select (Dropdown)
                  </SelectItem>
                  <SelectItem value="multi_select">
                    Multi Select (Checkboxes)
                  </SelectItem>
                  <SelectItem value="star_rating">1 to 5 Star Rating</SelectItem>
                  <SelectItem value="date">Date Picker</SelectItem>
                  <SelectItem value="time">Time Picker</SelectItem>
                  <SelectItem value="url">URL Link input</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {showOptionsField && (
              <div className="space-y-1.5">
                <Label htmlFor="lib-options">Options List (Comma-separated)</Label>
                <Textarea
                  id="lib-options"
                  value={libFormData.optionsRaw}
                  onChange={(e) =>
                    setLibFormData({
                      ...libFormData,
                      optionsRaw: e.target.value,
                    })
                  }
                  placeholder="e.g. Yes, No, Not sure"
                  required
                  disabled={libFormLoading}
                />
              </div>
            )}

            {showOptionsField && (
              <div className="flex items-center gap-2.5">
                <Checkbox
                  id="allowOther"
                  checked={libFormData.allowOther}
                  onCheckedChange={(checked) =>
                    setLibFormData({
                      ...libFormData,
                      allowOther: checked === true,
                    })
                  }
                  disabled={libFormLoading}
                />
                <Label htmlFor="allowOther" className="cursor-pointer">
                  Include &quot;Other&quot; option to write-in details
                </Label>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLibModalOpen(false)}
                disabled={libFormLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={libFormLoading}>
                {libFormLoading && <Loader2 className="animate-spin" />}
                Save Details
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={linkModalOpen} onOpenChange={setLinkModalOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Link Library Question</DialogTitle>
            <DialogDescription>
              Add a question from the library to this offering form.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleLinkSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Select Question</Label>
              <Select
                value={linkFormData.questionId}
                onValueChange={(val) =>
                  setLinkFormData({ ...linkFormData, questionId: val })
                }
                disabled={linkLoading}
              >
                <SelectTrigger className="h-auto min-h-9 w-full whitespace-normal text-left [&>span]:line-clamp-none [&>span]:block [&>span]:w-full">
                  <SelectValue placeholder="Choose a library question..." />
                </SelectTrigger>
                <SelectContent showSearch={true}>
                  {allQuestions
                    .filter((q) => !linkedQuestions.some((l) => l.id === q.id))
                    .map((q) => (
                      <SelectItem
                        key={q.id}
                        value={q.id}
                        className="whitespace-normal break-words py-2"
                      >
                        {q.fieldLabel} ({q.fieldType.replace("_", " ")})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="link-order">Layout Order Weight</Label>
                <Input
                  id="link-order"
                  type="text"
                  value={linkFormData.sortOrder === 0 ? "" : linkFormData.sortOrder}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLinkFormData({
                      ...linkFormData,
                      sortOrder: val === "" ? 0 : parseInt(val) || 0,
                    });
                  }}
                  required
                  disabled={linkLoading}
                />
              </div>
              <div className="flex h-9 items-center gap-2.5">
                <Checkbox
                  id="linkRequired"
                  checked={linkFormData.isRequired}
                  onCheckedChange={(checked) =>
                    setLinkFormData({
                      ...linkFormData,
                      isRequired: checked === true,
                    })
                  }
                  disabled={linkLoading}
                />
                <Label htmlFor="linkRequired" className="cursor-pointer">
                  Is Required field?
                </Label>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLinkModalOpen(false)}
                disabled={linkLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={linkLoading}>
                {linkLoading && <Loader2 className="animate-spin" />}
                Link Question
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editLinkModalOpen} onOpenChange={setEditLinkModalOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Edit Mapping Settings</DialogTitle>
            <DialogDescription>
              Change how this question appears on the offering form.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEditLinkSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-link-question">Question (Read-Only)</Label>
              <Input
                id="edit-link-question"
                value={editingLink?.fieldLabel || ""}
                readOnly
                disabled
              />
            </div>

            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-link-order">Layout Order Weight</Label>
                <Input
                  id="edit-link-order"
                  type="text"
                  value={
                    editLinkFormData.sortOrder === 0
                      ? ""
                      : editLinkFormData.sortOrder
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditLinkFormData({
                      ...editLinkFormData,
                      sortOrder: val === "" ? 0 : parseInt(val) || 0,
                    });
                  }}
                  required
                  disabled={editLinkLoading}
                />
              </div>
              <div className="flex h-9 items-center gap-2.5">
                <Checkbox
                  id="editLinkRequired"
                  checked={editLinkFormData.isRequired}
                  onCheckedChange={(checked) =>
                    setEditLinkFormData({
                      ...editLinkFormData,
                      isRequired: checked === true,
                    })
                  }
                  disabled={editLinkLoading}
                />
                <Label htmlFor="editLinkRequired" className="cursor-pointer">
                  Is Required field?
                </Label>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditLinkModalOpen(false)}
                disabled={editLinkLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={editLinkLoading}>
                {editLinkLoading && <Loader2 className="animate-spin" />}
                Save Settings
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteLibId !== null}
        onOpenChange={(open) => !open && setDeleteLibId(null)}
        tone="destructive"
        title="Delete Question"
        description="Are you sure? This will delete the question from the pool and UNLINK it from ALL sub-category forms!"
        confirmLabel="Delete"
        onConfirm={handleConfirmDeleteLib}
      />

      <ConfirmDialog
        open={unlinkConfirmId !== null}
        onOpenChange={(open) => !open && setUnlinkConfirmId(null)}
        tone="destructive"
        title="Unlink Question"
        description="Are you sure you want to remove this question from this offering form? Responses already submitted by users will remain archived."
        confirmLabel="Unlink"
        onConfirm={handleConfirmUnlink}
      />

      <AlertDialog
        open={!!blockedDeleteReason}
        onOpenChange={(open) => !open && setBlockedDeleteReason(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deletion Blocked</AlertDialogTitle>
            <AlertDialogDescription>{blockedDeleteReason}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function FormBuilderDashboardPage() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <FormBuilderDashboardContent />
    </Suspense>
  );
}
