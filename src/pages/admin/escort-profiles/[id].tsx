import { useParams } from "react-router-dom";
import { EscortEditor } from "@/components/Dashboard/Tools/Escort/EscortEditor";

export default function AdminEditEscortProfilePage() {
  const { id } = useParams<{ id: string }>();
  return <EscortEditor profileId={id} adminMode />;
}
