import { useRoute, type Route } from "./app";
import { Shell } from "./components/Shell";
import { Home } from "./views/Home";
import { StaffList } from "./views/StaffList";
import { StaffForm } from "./views/StaffForm";
import { StaffDetail } from "./views/StaffDetail";
import { Check, Verify } from "./views/Verify";
import { Settings } from "./views/Settings";
import { useApp } from "./app";

function Screen({ route }: { route: Route }) {
  const { me } = useApp();
  switch (route.name) {
    case "staff": return <StaffList filter={route.filter} />;
    case "new": return me.role === "admin" ? <StaffForm /> : <NoAccess />;
    case "edit": return me.role === "admin" ? <StaffForm id={route.id} /> : <NoAccess />;
    case "view": return <StaffDetail id={route.id} />;
    case "verify": return <Verify />;
    case "check": return <Check token={route.token} />;
    case "settings": return <Settings />;
    default: return <Home />;
  }
}

function NoAccess() {
  return <p className="errbox">Only admins can add or edit staff.</p>;
}

/** The signed-in app. */
export function Root() {
  const route = useRoute();
  return (
    <Shell route={route}>
      <Screen key={route.name + ("id" in route ? route.id : "")} route={route} />
    </Shell>
  );
}
