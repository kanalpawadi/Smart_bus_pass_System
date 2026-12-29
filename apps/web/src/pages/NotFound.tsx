import { Link } from "react-router-dom";
import { PageHeader } from "@/components/shared";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <><PageHeader title="Page not found" description="The address may be mistyped, or the page may have moved." /><Button asChild><Link to="/">Go to your home page</Link></Button></>;
}
