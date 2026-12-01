import { useParams } from "react-router-dom";
import { EscortEditor } from "@/components/Dashboard/Tools/Escort/EscortEditor";

export default function EditEscortProfilePage() {
  const { id } = useParams<{ id: string }>();
  return <EscortEditor profileId={id} />;
}
