import { useState } from "react";
import { useParams } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { FilterBar } from "@/components/shared/FilterBar";
import { useDebounce } from "@/hooks/useDebounce";
import { ACCESS_REQUEST_COPY } from "../constants";
import { AccessRequestsPanel } from "../components/AccessRequestsPanel";

export default function AccessRequestsPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const [search, setSearch] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const debouncedSearch = useDebounce(search, 300);

  return (
    <div>
      <Header title={ACCESS_REQUEST_COPY.PAGE_TITLE} subtitle={ACCESS_REQUEST_COPY.PAGE_SUBTITLE} />
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        onRefresh={() => setRefreshKey((k) => k + 1)}
        sortBy=""
        sortOrder="asc"
        onSortOrderToggle={() => undefined}
      />
      <AccessRequestsPanel
        workspaceId={workspaceId!}
        search={debouncedSearch}
        refreshKey={refreshKey}
      />
    </div>
  );
}
