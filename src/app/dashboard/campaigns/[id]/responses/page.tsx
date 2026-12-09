"use client";

import React, { useState, useEffect, useCallback, use, Suspense } from "react";
import Link from "next/link";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta } from "@/lib/pagination";
import {
  ArrowLeft,
  Download,
  AlertCircle,
  Inbox,
  Loader2,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import type {
  Campaign,
  CampaignQuestion,
  CampaignResponseRow,
} from "@/types/campaign";

type Props = {
  params: Promise<{ id: string }>;
};

function CampaignResponsesPageContent({ params }: Props) {
  const { id } = use(params);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL pagination params
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "25");

  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<CampaignResponseRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statsData, setStatsData] = useState<{
    campaign: Campaign;
    questions: CampaignQuestion[];
    responses: CampaignResponseRow[];
  } | null>(null);

  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  const pushParams = useCallback(
    (newParams: Record<string, string>, replace = false) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(newParams).forEach(([k, v]) => {
        if (v) params.set(k, v);
        else params.delete(k);
      });
      const url = `${pathname}?${params.toString()}`;
      if (replace) router.replace(url);
      else router.push(url);
    },
    [pathname, router, searchParams]
  );

  useEffect(() => {
    const urlParams: Record<string, string> = {};
    let changed = false;
    if (!searchParams.get("page")) {
      urlParams.page = "1";
      changed = true;
    }
    if (!searchParams.get("limit")) {
      urlParams.limit = "25";
      changed = true;
    }
    if (changed) {
      pushParams(urlParams, true);
    }
  }, [searchParams, pushParams]);

  const fetchStats = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch(`/api/campaigns/${id}/results?page=${page}&limit=${limit}`);
      if (!res.ok) throw new Error("Failed to fetch responses.");
      const json = await res.json();
      if (json.success) {
        setStatsData(json);
        if (json.pagination) {
          setPagination(json.pagination);
        }
      }
    } catch {
      toast.error("Failed to load campaign responses.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, page, limit]);

  useRealtime(["campaigns", "campaign_responses", "campaign_answers"], () => fetchStats(true));

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleDeleteResponse = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/campaigns/${id}/results/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to delete response.");
      toast.success("Response deleted.");
      setDeleteTarget(null);
      // If the last row on a page was removed, step back a page.
      if (statsData && statsData.responses.length === 1 && page > 1) {
        pushParams({ page: String(page - 1) }, true);
      } else {
        await fetchStats(true);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete response.");
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      setExporting(true);
      toast.loading("Fetching all responses for export...", { id: "export-csv" });
      const res = await fetch(`/api/campaigns/${id}/results?export=true`);
      if (!res.ok) throw new Error();
      const json = await res.json();

      if (!json.success || !json.responses || json.responses.length === 0) {
        toast.dismiss("export-csv");
        toast.error("No submissions to export.");
        return;
      }

      const questionsList: CampaignQuestion[] = json.questions || [];
      const allResponses: CampaignResponseRow[] = json.responses;

      const headers = [
        ...questionsList.map((q) => `"${q.prompt.replace(/"/g, '""')}"`),
        "Submitted At",
      ];

      const rows = allResponses.map((resp) => {
        const cells = [
          ...questionsList.map((q) => {
            const val = resp.answers[q.id];
            if (Array.isArray(val)) return `"${val.join(", ").replace(/"/g, '""')}"`;
            if (val === null || val === undefined) return "";
            return `"${String(val).replace(/"/g, '""')}"`;
          }),
          resp.submittedAt ? new Date(resp.submittedAt).toLocaleString() : "",
        ];
        return cells.join(",");
      });

      const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `${json.campaign.title}_responses.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.dismiss("export-csv");
      toast.success("CSV report downloaded!");
    } catch {
      toast.dismiss("export-csv");
      toast.error("Failed to export responses.");
    } finally {
      setExporting(false);
    }
  };

  if (loading) return <PageLoader />;

  if (!statsData) {
    return (
      <Card>
        <EmptyState
          icon={AlertCircle}
          title="Responses not found"
          description="This campaign may have been deleted."
          action={
            <Button asChild variant="outline">
              <Link href="/dashboard/campaigns">
                <ArrowLeft /> Back to campaigns
              </Link>
            </Button>
          }
        />
      </Card>
    );
  }

  const columnCount = statsData.questions.length + 2;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
            <Link href="/dashboard/campaigns">
              <ArrowLeft /> Campaigns
            </Link>
          </Button>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="truncate">{statsData.campaign.title}</span>
            <Badge variant="secondary" className="font-medium">
              {pagination.total} {pagination.total === 1 ? "response" : "responses"}
            </Badge>
          </span>
        }
        description="Submissions follow the same order as your form: sections first, then questions."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/dashboard/campaigns/${id}/edit`}>
                <Pencil /> Edit form
              </Link>
            </Button>
            <Button onClick={handleExportCSV} disabled={exporting}>
              {exporting ? <Loader2 className="animate-spin" /> : <Download />}
              Export CSV
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        <TablePaginationFooter pagination={pagination} variant="top" />
        <Card className="gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                {statsData.questions.map((q) => (
                  <TableHead key={q.id} className="min-w-[160px] max-w-[260px] whitespace-normal py-3 align-top">
                    {q.prompt}
                  </TableHead>
                ))}
                <TableHead className="whitespace-nowrap py-3">Submitted at</TableHead>
                <TableHead className="w-14 pr-4 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {statsData.responses.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columnCount} className="p-0">
                    <EmptyState
                      icon={Inbox}
                      title="No submissions yet"
                      description="Share the public link and responses will show up here."
                    />
                  </TableCell>
                </TableRow>
              ) : (
                statsData.responses.map((resp) => (
                  <TableRow key={resp.id}>
                    {statsData.questions.map((q) => {
                      const val = resp.answers[q.id];
                      const displayVal = Array.isArray(val)
                        ? val.join(", ")
                        : val !== null && val !== undefined
                        ? String(val)
                        : "-";

                      const isUrl =
                        displayVal !== "-" &&
                        (displayVal.startsWith("http://") ||
                          displayVal.startsWith("https://") ||
                          q.questionType === "URL");
                      return (
                        <TableCell key={q.id} className="max-w-[260px] whitespace-normal break-words align-top text-sm">
                          {isUrl ? (
                            <a
                              href={displayVal.startsWith("http") ? displayVal : `https://${displayVal}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#b86a16] hover:underline"
                            >
                              {displayVal}
                            </a>
                          ) : (
                            displayVal
                          )}
                        </TableCell>
                      );
                    })}
                    <TableCell className="whitespace-nowrap align-top text-sm text-muted-foreground">
                      {resp.submittedAt ? formatDate(resp.submittedAt) : "-"}
                    </TableCell>
                    <TableCell className="pr-4 text-right align-top">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setDeleteTarget(resp)}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        aria-label="Delete response"
                        title="Delete response"
                      >
                        <Trash2 />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
        <TablePaginationFooter pagination={pagination} variant="bottom" />
      </div>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this response?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the submission and all its answers. It will also disappear
              from exports. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                handleDeleteResponse();
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function CampaignResponsesPage({ params }: Props) {
  return (
    <Suspense fallback={<PageLoader />}>
      <CampaignResponsesPageContent params={params} />
    </Suspense>
  );
}
