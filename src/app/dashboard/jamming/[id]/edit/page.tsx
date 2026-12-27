import { JammingForm } from "@/components/dashboard/jamming/jamming-form";

export default async function EditJammingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <JammingForm id={id} />;
}
