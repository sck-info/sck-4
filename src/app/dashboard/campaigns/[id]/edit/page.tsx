import { CampaignForm } from "@/components/dashboard/campaigns/campaign-form";

export default async function EditCampaignPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CampaignForm mode="edit" campaignId={id} />;
}
