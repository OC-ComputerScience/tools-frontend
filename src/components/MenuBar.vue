<script setup>
import ocLogo from "/oc-logo-white.png";
import { ref, onMounted, onBeforeUnmount, computed, watch, nextTick } from "vue";
import Utils from "../config/utils";
import AuthServices from "../services/authServices";
import MenuOptionServices from "../services/menuOptionServices";
import RoleServices from "../services/roleServices";
import UserServices from "../services/userServices";
import { useRouter } from "vue-router";

const router = useRouter();
const user = ref(null);
const title = ref("Tools");
const initials = ref("");
const name = ref("");
const logoURL = ref("");
const allMenuOptions = ref([]);
const allRoles = ref([]);
const menuOptionsEl = ref(null);
const barHeight = ref(64);
const menuViewRoleId = ref(null);
const profileMenuOpen = ref(false);
let menuObserver;

const isAdminUser = computed(() => {
  if (!user.value) return false;
  if (user.value.isAdmin === true) return true;
  if (user.value.roles && Array.isArray(user.value.roles)) {
    return user.value.roles.some(
      (role) =>
        Number(role.id) === 1 ||
        (role.name || "").toLowerCase() === "admin"
    );
  }
  return false;
});

const menuRoleChoices = computed(() => {
  const roles = Array.isArray(allRoles.value) ? [...allRoles.value] : [];
  return roles.sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""))
  );
});

const showMenuRoleSelect = computed(
  () => isAdminUser.value && menuRoleChoices.value.length > 0
);

const applyDefaultMenuViewRole = () => {
  if (!isAdminUser.value || !menuRoleChoices.value.length) {
    menuViewRoleId.value = null;
    return;
  }
  const stored = Utils.getStore("menuViewRoleId");
  const storedId = stored == null || stored === "" ? null : Number(stored);
  const hasStored = menuRoleChoices.value.some(
    (role) => Number(role.id) === storedId
  );
  if (hasStored) {
    menuViewRoleId.value = storedId;
    return;
  }
  const adminRole = menuRoleChoices.value.find(
    (role) =>
      Number(role.id) === 1 || (role.name || "").toLowerCase() === "admin"
  );
  menuViewRoleId.value = Number((adminRole || menuRoleChoices.value[0]).id);
  Utils.setStore("menuViewRoleId", menuViewRoleId.value);
};

const onMenuViewRoleChange = (roleId) => {
  menuViewRoleId.value = roleId == null || roleId === "" ? null : Number(roleId);
  if (menuViewRoleId.value != null) {
    Utils.setStore("menuViewRoleId", menuViewRoleId.value);
  } else {
    Utils.removeItem("menuViewRoleId");
  }
};

const loadRoles = async () => {
  if (!isAdminUser.value) {
    allRoles.value = [];
    return;
  }
  try {
    const response = await RoleServices.getAllRoles();
    allRoles.value = response.data || [];
  } catch (error) {
    console.error("Error loading roles:", error);
    allRoles.value = Array.isArray(user.value?.roles) ? [...user.value.roles] : [];
  }
  applyDefaultMenuViewRole();
};

const resetMenu = async () => {
  user.value = null;
  user.value = Utils.getStore("user");
  if (user.value) {
    const first = user.value.fName?.[0] || "";
    const last = user.value.lName?.[0] || "";
    initials.value = `${first}${last}`.toUpperCase() || "?";
    name.value = `${user.value.fName || ""} ${user.value.lName || ""}`.trim();

    if (!user.value.roles || !Array.isArray(user.value.roles)) {
      try {
        const response = await UserServices.getUser(user.value.id || user.value.userId);
        if (response.data && response.data.roles) {
          user.value = { ...user.value, roles: response.data.roles };
          Utils.setStore("user", user.value);
        }
      } catch (error) {
        console.error("Error refreshing user data:", error);
      }
    }

    await loadRoles();
    loadMenuOptions();
  }
};

const loadMenuOptions = () => {
  if (!user.value || !user.value.roles || !Array.isArray(user.value.roles) || user.value.roles.length === 0) {
    return;
  }

  MenuOptionServices.getAllMenuOptions()
    .then((response) => {
      allMenuOptions.value = response.data || [];
    })
    .catch((error) => {
      console.error("Error loading menu options:", error);
      allMenuOptions.value = [];
    });
};

// Menu display only: admins can preview another role's menus.
// Page access still uses the user's full role set.
const accessibleMenuOptions = computed(() => {
  if (!user.value || !user.value.roles || !Array.isArray(user.value.roles) || user.value.roles.length === 0) {
    return [];
  }

  if (allMenuOptions.value.length === 0) {
    return [];
  }

  const userRoleIds = user.value.roles.map((role) => Number(role.id));
  const menuRoleIds =
    showMenuRoleSelect.value && menuViewRoleId.value != null
      ? [Number(menuViewRoleId.value)]
      : userRoleIds;

  const accessible = allMenuOptions.value.filter((menuOption) => {
    if (!menuOption.roles || menuOption.roles.length === 0) {
      return false;
    }
    return menuOption.roles.some((role) => menuRoleIds.includes(Number(role.id)));
  });

  return accessible.sort((a, b) => a.option.localeCompare(b.option));
});

const syncBarHeight = () => {
  const menu = menuOptionsEl.value;
  if (!menu) {
    barHeight.value = 64;
    return;
  }
  const next = Math.max(64, menu.scrollHeight + 16);
  if (next !== barHeight.value) barHeight.value = next;
};

const menuLink = (menuOption) => {
  if (menuOption.routeName && router.hasRoute(menuOption.routeName)) {
    return { to: { name: menuOption.routeName } };
  }
  return {};
};

const isDeanUser = computed(() => {
  if (!user.value?.roles || !Array.isArray(user.value.roles)) return false;
  return user.value.roles.some((role) => (role.name || "").toLowerCase() === "dean");
});

const defaultRoute = computed(() => {
  if (!user.value) return { name: "login" };
  if (isAdminUser.value) return { name: "dashboard" };
  if (isDeanUser.value) return { name: "deanDashboard" };
  return { name: "facultyDashboard" };
});

const logout = () => {
  profileMenuOpen.value = false;
  AuthServices.logoutUser(user.value)
    .then(() => {
      Utils.removeItem("user");
      Utils.removeItem("menuViewRoleId");
      router.push({ name: "login" });
    })
    .catch((error) => {
      console.log("error", error);
    });
};

watch(
  () => user.value,
  () => {
    if (user.value) {
      loadRoles();
      loadMenuOptions();
    }
  }
);

watch(menuOptionsEl, (el) => {
  menuObserver?.disconnect();
  if (!el) {
    barHeight.value = 64;
    return;
  }
  menuObserver = new ResizeObserver(() => syncBarHeight());
  menuObserver.observe(el);
  syncBarHeight();
});

watch(accessibleMenuOptions, () => nextTick(syncBarHeight));
watch(menuRoleChoices, () => applyDefaultMenuViewRole());

onMounted(() => {
  logoURL.value = ocLogo;
  resetMenu();
});

onBeforeUnmount(() => {
  menuObserver?.disconnect();
});
</script>

<template>
  <div>
    <v-app-bar class="app-menu-bar" :height="barHeight">
      <router-link :to="defaultRoute">
        <v-img
          class="mx-2"
          :src="logoURL"
          height="50"
          width="50"
          contain
        ></v-img>
      </router-link>
      <v-toolbar-title class="title">
        {{ title }}
      </v-toolbar-title>
      <div
        v-if="user && accessibleMenuOptions.length > 0"
        ref="menuOptionsEl"
        class="menu-options"
      >
        <v-btn
          v-for="menuOption in accessibleMenuOptions"
          :key="menuOption.id"
          class="mx-2"
          v-bind="menuLink(menuOption)"
        >
          {{ menuOption.option }}
        </v-btn>
      </div>
      <div v-if="user" class="menu-end">
        <v-menu
          v-model="profileMenuOpen"
          location="bottom end"
          :close-on-content-click="false"
          min-width="260"
        >
          <template #activator="{ props: menuProps }">
            <v-btn
              v-bind="menuProps"
              icon
              class="profile-button"
              aria-label="Open profile menu"
            >
              <v-avatar class="profile-button" color="primary" size="40">
                <span class="profile-initials">{{ initials }}</span>
              </v-avatar>
            </v-btn>
          </template>
          <v-card class="profile-menu-card">
            <v-card-text class="text-center pb-2">
              <v-avatar class="profile-button mt-2 mb-2" color="primary" size="48">
                <span class="profile-initials">{{ initials }}</span>
              </v-avatar>
              <div class="text-h6">{{ name }}</div>
              <div class="text-caption">{{ user.email }}</div>
              <div v-if="isAdminUser" class="text-caption mt-1">Admin</div>
            </v-card-text>

            <template v-if="showMenuRoleSelect">
              <v-divider class="mb-3"></v-divider>
              <div class="px-4 pb-3 text-left">
                <label class="menu-as-label" for="menu-as-role">Menu as</label>
                <select
                  id="menu-as-role"
                  class="menu-as-native"
                  :value="menuViewRoleId ?? ''"
                  @change="onMenuViewRoleChange($event.target.value)"
                >
                  <option
                    v-for="role in menuRoleChoices"
                    :key="role.id"
                    :value="role.id"
                  >
                    {{ role.name || `Role ${role.id}` }}
                  </option>
                </select>
              </div>
            </template>

            <v-divider></v-divider>
            <v-list density="compact">
              <v-list-item title="Logout" @click="logout"></v-list-item>
            </v-list>
          </v-card>
        </v-menu>
      </div>
    </v-app-bar>
  </div>
</template>

<style>
.app-menu-bar .v-toolbar__content {
  overflow: visible !important;
  height: auto !important;
  align-items: center;
}

.app-menu-bar .v-toolbar-title {
  flex: 0 0 auto;
  font-family: "Standard CT", "StandardCT", sans-serif;
  font-size: 28px !important;
  font-weight: 400;
  letter-spacing: 0;
  text-transform: uppercase;
}

.menu-options {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  align-self: flex-start;
  min-width: 0;
  row-gap: 4px;
}

.menu-options .v-btn {
  font-weight: 700;
}

.menu-end {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  margin-left: 8px;
  z-index: 2;
}

.v-app-bar .profile-button.v-btn,
.v-avatar.profile-button {
  border-radius: 50% !important;
  background-color: #811429 !important;
  color: #ffffff !important;
}

.profile-initials {
  color: #ffffff !important;
  font-weight: 700;
}

.profile-menu-card {
  border: 1px solid #707070 !important;
}

.menu-as-label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 4px;
  color: rgba(0, 0, 0, 0.6);
}

.menu-as-native {
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid #707070;
  background: #fff;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
</style>
