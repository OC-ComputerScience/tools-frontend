<script setup>
import { ref, computed, watch, onMounted } from "vue";
import MajorOutcomeServices from "../services/majorOutcomeServices";
import MajorServices from "../services/majorServices";
import DepartmentServices from "../services/departmentServices";
import UniversityOutcomeServices from "../services/universityOutcomeServices";
import UserServices from "../services/userServices";
import Utils from "../config/utils";

const levelOptions = [
  { title: "Undergraduate", value: "undergraduate" },
  { title: "Graduate", value: "graduate" },
];

const dialog = ref(false);
const deleteDialog = ref(false);
const majorDialog = ref(false);
const itemToDelete = ref(null);
const loading = ref(false);
const loadingDepartments = ref(false);
const loadingMajors = ref(false);
const outcomes = ref([]);
const majors = ref([]);
const departments = ref([]);
const universityOutcomes = ref([]);
const selectedDepartmentId = ref(null);
const selectedMajorId = ref(null);
const user = ref(null);

const hasRole = (roleName) => {
  const roles = user.value?.roles;
  if (!Array.isArray(roles)) return false;
  return roles.some((role) => (role.name || "").toLowerCase() === roleName);
};

const isDepartmentChair = computed(() => hasRole("department chair"));
const isDean = computed(() => hasRole("dean"));
const isProvost = computed(() => hasRole("provost"));

const visibleDepartments = computed(() => {
  const userId = Number(user.value?.id || user.value?.userId);
  if (isProvost.value) {
    return departments.value.filter(
      (department) => Number(department.university?.provostUserId) === userId
    );
  }
  if (isDean.value) {
    return departments.value.filter(
      (department) => Number(department.college?.deanUserId) === userId
    );
  }
  if (isDepartmentChair.value) {
    return departments.value.filter((department) => Number(department.chairUserId) === userId);
  }
  return departments.value;
});

const restrictsDepartments = computed(() => isProvost.value || isDean.value || isDepartmentChair.value);

const lockedDepartment = computed(() =>
  restrictsDepartments.value && visibleDepartments.value.length === 1
    ? visibleDepartments.value[0]
    : null
);

const selectedDepartment = computed(() =>
  departments.value.find((department) => department.id === selectedDepartmentId.value) || null
);

const departmentLabel = (department) => {
  if (!department) return "";
  return department.name || "";
};

const majorsForDepartment = computed(() => {
  if (!selectedDepartmentId.value) return [];
  return majors.value.filter(
    (major) => Number(major.departmentId ?? major.department?.id) === Number(selectedDepartmentId.value)
  );
});

const selectedMajor = computed(() =>
  majors.value.find((major) => major.id === selectedMajorId.value) || null
);

const majorLabel = (major) => {
  if (!major) return "";
  const type = major.type ? ` (${major.type})` : "";
  return `${major.description || ""}${type}`;
};

const filteredOutcomes = computed(() => {
  if (!selectedMajorId.value) return [];
  return outcomes.value.filter(
    (outcome) => Number(outcome.majorId ?? outcome.major?.id) === Number(selectedMajorId.value)
  );
});

const editedIndex = ref(-1);
const editedItem = ref({
  majorId: null,
  universityOutcomeId: null,
  number: "",
  name: "",
  description: "",
  level: "undergraduate",
  effectiveDate: null,
  endDate: null,
});
const defaultItem = {
  majorId: null,
  universityOutcomeId: null,
  number: "",
  name: "",
  description: "",
  level: "undergraduate",
  effectiveDate: null,
  endDate: null,
};

const editedMajor = ref({
  id: null,
  departmentId: null,
  code: "",
  description: "",
  type: "",
});

const formErrors = ref({
  universityOutcomeId: false,
  number: false,
  name: false,
  description: false,
  level: false,
  effectiveDate: false,
});

const majorFormErrors = ref({
  code: false,
  description: false,
});

const isFormValid = computed(() => {
  return Boolean(
    editedItem.value.majorId &&
      editedItem.value.universityOutcomeId &&
      editedItem.value.number &&
      editedItem.value.name &&
      String(editedItem.value.description || "").trim() &&
      editedItem.value.level &&
      editedItem.value.effectiveDate
  );
});

const isMajorFormValid = computed(() => {
  return Boolean(editedMajor.value.code && editedMajor.value.description);
});

const universityOutcomeLabel = (outcome) => {
  if (!outcome) return "";
  return `${outcome.number} - ${outcome.name}`;
};

const universityOutcomesForMajor = computed(() => {
  const majorId = Number(editedItem.value.majorId);
  if (!majorId) return [];
  const major = majors.value.find((m) => Number(m.id) === majorId);
  const departmentId = Number(major?.departmentId ?? major?.department?.id);
  const department =
    departments.value.find((d) => Number(d.id) === departmentId) || major?.department;
  const universityId = Number(department?.universityId ?? department?.university?.id);
  if (!universityId || !editedItem.value.level) return [];
  return universityOutcomes.value.filter(
    (outcome) =>
      Number(outcome.universityId ?? outcome.university?.id) === universityId &&
      outcome.level === editedItem.value.level
  );
});

const headers = [
  { title: "Number", key: "number", sortable: true },
  { title: "Name", key: "name", sortable: true },
  { title: "University Outcome", key: "universityOutcomes", sortable: false },
  { title: "Level", key: "level", sortable: true },
  { title: "Effective Date", key: "effectiveDate", sortable: true },
  { title: "End Date", key: "endDate", sortable: true },
  { title: "Description", key: "description", sortable: true },
  { title: "Actions", key: "actions", sortable: false },
];

const formatDate = (value) => {
  if (!value) return "";
  const text = String(value).slice(0, 10);
  const [year, month, day] = text.split("-");
  if (!year || !month || !day) return text;
  return `${month}/${day}/${year}`;
};

const toDateInput = (value) => {
  if (!value) return null;
  return String(value).slice(0, 10);
};

const formTitle = computed(() => {
  return editedIndex.value === -1 ? "New Major Outcome" : "Edit Major Outcome";
});

const initialize = () => {
  loading.value = true;
  MajorOutcomeServices.getAll()
    .then((response) => {
      outcomes.value = response.data;
    })
    .catch((error) => {
      console.error("Error fetching major outcomes:", error);
    });

  loadingMajors.value = true;
  MajorServices.getAllMajors()
    .then((response) => {
      majors.value = response.data || [];
    })
    .catch((error) => {
      console.error("Error fetching majors:", error);
    })
    .finally(() => {
      loadingMajors.value = false;
    });

  loadingDepartments.value = true;
  DepartmentServices.getAll()
    .then((response) => {
      departments.value = response.data || [];
      if (lockedDepartment.value) {
        selectedDepartmentId.value = lockedDepartment.value.id;
      } else if (
        restrictsDepartments.value &&
        !visibleDepartments.value.some((department) => department.id === selectedDepartmentId.value)
      ) {
        selectedDepartmentId.value = null;
      }
    })
    .catch((error) => {
      console.error("Error fetching departments:", error);
    })
    .finally(() => {
      loadingDepartments.value = false;
    });

  UniversityOutcomeServices.getAll()
    .then((response) => {
      universityOutcomes.value = response.data;
    })
    .catch((error) => {
      console.error("Error fetching university outcomes:", error);
    })
    .finally(() => {
      loading.value = false;
    });
};

watch(selectedDepartmentId, () => {
  selectedMajorId.value = null;
});

const onLevelChange = () => {
  formErrors.value.level = false;
  clearUniversityOutcomeIfNotAllowed();
};

const universityOutcomeListLabel = (item) => {
  const assigned = item.universityOutcomes || [];
  if (!assigned.length) return "";
  const outcome = assigned[0];
  const level = outcome.level === "graduate" ? "Graduate" : "Undergraduate";
  return `${outcome.number} - ${outcome.name} (${level})`;
};

const clearUniversityOutcomeIfNotAllowed = () => {
  const allowedIds = new Set(
    universityOutcomesForMajor.value.map((outcome) => Number(outcome.id))
  );
  if (!allowedIds.has(Number(editedItem.value.universityOutcomeId))) {
    editedItem.value.universityOutcomeId = null;
  }
};

const editItem = (item) => {
  editedIndex.value = outcomes.value.indexOf(item);
  editedItem.value = Object.assign({}, item);
  editedItem.value.universityOutcomeId = (item.universityOutcomes || [])[0]?.id || null;
  editedItem.value.effectiveDate = toDateInput(item.effectiveDate);
  editedItem.value.endDate = toDateInput(item.endDate);
  dialog.value = true;
};

const deleteItem = (item) => {
  itemToDelete.value = item;
  deleteDialog.value = true;
};

const confirmDelete = () => {
  const index = outcomes.value.indexOf(itemToDelete.value);
  MajorOutcomeServices.delete(itemToDelete.value.id)
    .then(() => {
      outcomes.value.splice(index, 1);
      deleteDialog.value = false;
      itemToDelete.value = null;
    })
    .catch((error) => {
      console.error("Error deleting major outcome:", error);
    });
};

const close = () => {
  dialog.value = false;
  editedItem.value = Object.assign({}, defaultItem);
  editedIndex.value = -1;
};

const save = () => {
  const payload = {
    majorId: editedIndex.value > -1 ? editedItem.value.majorId : selectedMajorId.value,
    universityOutcomeId: editedItem.value.universityOutcomeId || null,
    number: editedItem.value.number,
    name: editedItem.value.name,
    description: String(editedItem.value.description || "").trim(),
    level: editedItem.value.level,
    effectiveDate: editedItem.value.effectiveDate || null,
    endDate: editedItem.value.endDate || null,
  };

  if (editedIndex.value > -1) {
    MajorOutcomeServices.update(editedItem.value.id, payload)
      .then((response) => {
        Object.assign(outcomes.value[editedIndex.value], response.data);
        close();
      })
      .catch((error) => {
        console.error("Error updating major outcome:", error);
      });
  } else {
    MajorOutcomeServices.create(payload)
      .then((response) => {
        outcomes.value.push(response.data);
        close();
      })
      .catch((error) => {
        console.error("Error creating major outcome:", error);
      });
  }
};

const openMajorEdit = () => {
  if (!selectedMajor.value) return;
  editedMajor.value = {
    id: selectedMajor.value.id,
    departmentId: selectedMajor.value.departmentId ?? selectedMajor.value.department?.id ?? null,
    code: selectedMajor.value.code || "",
    description: selectedMajor.value.description || "",
    type: selectedMajor.value.type || "",
  };
  majorFormErrors.value = { code: false, description: false };
  majorDialog.value = true;
};

const closeMajorDialog = () => {
  majorDialog.value = false;
};

const saveMajor = () => {
  if (!isMajorFormValid.value || !editedMajor.value.id) return;
  const payload = {
    departmentId: editedMajor.value.departmentId || null,
    code: editedMajor.value.code,
    description: editedMajor.value.description,
    type: editedMajor.value.type ? String(editedMajor.value.type).slice(0, 10) : null,
  };
  MajorServices.updateMajor(editedMajor.value.id, payload)
    .then((response) => {
      const index = majors.value.findIndex((major) => major.id === editedMajor.value.id);
      if (index > -1) {
        Object.assign(majors.value[index], response.data);
      }
      closeMajorDialog();
    })
    .catch((error) => {
      console.error("Error updating major:", error);
    });
};

const ensureUser = async () => {
  user.value = Utils.getStore("user");
  if (!user.value || (user.value.roles && Array.isArray(user.value.roles))) return;
  try {
    const response = await UserServices.getUser(user.value.id || user.value.userId);
    if (response.data?.roles) {
      user.value = { ...user.value, roles: response.data.roles };
      Utils.setStore("user", user.value);
    }
  } catch (error) {
    console.error("Error refreshing user data:", error);
  }
};

const openDialog = () => {
  if (!selectedMajorId.value) return;
  editedItem.value = Object.assign({}, defaultItem);
  editedItem.value.majorId = selectedMajorId.value;
  editedIndex.value = -1;
  dialog.value = true;
};

onMounted(async () => {
  await ensureUser();
  initialize();
});
</script>

<template>
  <div>
    <v-container>
      <v-toolbar>
        <v-toolbar-title>Manage Major Outcomes</v-toolbar-title>
        <v-spacer></v-spacer>
        <v-btn color="primary" :disabled="!selectedMajorId" @click="openDialog()">Add Major Outcome</v-btn>
      </v-toolbar>
      <br />

      <v-row>
        <v-col cols="12" md="6">
          <div v-if="lockedDepartment" class="v-card-title px-0">
            {{ departmentLabel(lockedDepartment) }}
          </div>
          <v-autocomplete
            v-else
            v-model="selectedDepartmentId"
            :items="visibleDepartments"
            :item-title="departmentLabel"
            item-value="id"
            label="Department"
            :loading="loadingDepartments"
            clearable
          ></v-autocomplete>
        </v-col>
        <v-col cols="12" md="6">
          <div class="d-flex align-center ga-2">
            <v-autocomplete
              v-model="selectedMajorId"
              :items="majorsForDepartment"
              :item-title="majorLabel"
              item-value="id"
              label="Major / Degree"
              :loading="loadingMajors"
              :disabled="!selectedDepartmentId"
              clearable
              class="flex-grow-1"
            ></v-autocomplete>
            <v-btn
              color="secondary"
              variant="outlined"
              :disabled="!selectedMajorId"
              @click="openMajorEdit"
            >
              Edit
            </v-btn>
          </div>
        </v-col>
      </v-row>

      <v-card>
        <v-card-title>Major Outcomes</v-card-title>
        <v-card-text>
          <v-data-table
            :headers="headers"
            :items="filteredOutcomes"
            :loading="loading"
          >
            <template v-slot:[`item.universityOutcomes`]="{ item }">
              {{ universityOutcomeListLabel(item) || "" }}
            </template>
            <template v-slot:[`item.level`]="{ item }">
              {{ item.level === "graduate" ? "Graduate" : "Undergraduate" }}
            </template>
            <template v-slot:[`item.effectiveDate`]="{ item }">
              {{ formatDate(item.effectiveDate) || "" }}
            </template>
            <template v-slot:[`item.endDate`]="{ item }">
              {{ formatDate(item.endDate) || "" }}
            </template>
            <template v-slot:item.actions="{ item }">
              <v-icon small class="mr-2" @click="editItem(item)">
                mdi-pencil
              </v-icon>
              <v-icon small @click="deleteItem(item)"> mdi-delete </v-icon>
            </template>
          </v-data-table>
        </v-card-text>
      </v-card>

      <v-dialog v-model="dialog" max-width="640px">
        <v-card>
          <v-card-title class="d-flex flex-column align-start">
            <span class="text-h5">{{ formTitle }}</span>
            <span v-if="selectedMajor" class="text-body-1 mt-1">
              {{ majorLabel(selectedMajor) }}
            </span>
          </v-card-title>

          <v-card-text>
            <v-container>
              <v-row>
                <v-col cols="12">
                  <v-autocomplete
                    v-model="editedItem.universityOutcomeId"
                    :items="universityOutcomesForMajor"
                    :item-title="universityOutcomeLabel"
                    item-value="id"
                    label="University Outcome"
                    required
                    :error="formErrors.universityOutcomeId"
                    :error-messages="
                      formErrors.universityOutcomeId
                        ? 'University Outcome is required'
                        : ''
                    "
                    :disabled="!editedItem.majorId"
                    clearable
                    @update:model-value="formErrors.universityOutcomeId = false"
                  ></v-autocomplete>
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="editedItem.number"
                    label="Number"
                    required
                    :error="formErrors.number"
                    :error-messages="formErrors.number ? 'Number is required' : ''"
                    @input="formErrors.number = false"
                  ></v-text-field>
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="editedItem.name"
                    label="Name"
                    required
                    :error="formErrors.name"
                    :error-messages="formErrors.name ? 'Name is required' : ''"
                    @input="formErrors.name = false"
                  ></v-text-field>
                </v-col>
                <v-col cols="12">
                  <v-textarea
                    v-model="editedItem.description"
                    label="Description"
                    required
                    :error="formErrors.description"
                    :error-messages="formErrors.description ? 'Description is required' : ''"
                    @update:model-value="formErrors.description = false"
                  ></v-textarea>
                </v-col>
                <v-col cols="12">
                  <v-select
                    v-model="editedItem.level"
                    :items="levelOptions"
                    label="Level"
                    required
                    :error="formErrors.level"
                    :error-messages="formErrors.level ? 'Level is required' : ''"
                    @update:model-value="onLevelChange"
                  ></v-select>
                </v-col>
                <v-col cols="12" sm="6">
                  <v-text-field
                    v-model="editedItem.effectiveDate"
                    label="Effective Date"
                    type="date"
                    required
                    :error="formErrors.effectiveDate"
                    :error-messages="formErrors.effectiveDate ? 'Effective Date is required' : ''"
                    @update:model-value="formErrors.effectiveDate = false"
                  ></v-text-field>
                </v-col>
                <v-col cols="12" sm="6">
                  <v-text-field
                    v-model="editedItem.endDate"
                    label="End Date"
                    type="date"
                  ></v-text-field>
                </v-col>
              </v-row>
            </v-container>
          </v-card-text>

          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn color="blue darken-1" text @click="close" class="dialog-cancel">Cancel</v-btn>
            <v-btn
              color="blue darken-1"
              text
              @click="save"
              :disabled="!isFormValid"
              class="dialog-save"
            >
              Save
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <v-dialog v-model="majorDialog" max-width="500px">
        <v-card>
          <v-card-title>
            <span class="text-h5">Edit Degree</span>
          </v-card-title>
          <v-card-text>
            <v-container>
              <v-row>
                <v-col cols="12">
                  <v-autocomplete
                    v-model="editedMajor.departmentId"
                    :items="departments"
                    :item-title="departmentLabel"
                    item-value="id"
                    label="Department"
                    clearable
                  ></v-autocomplete>
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="editedMajor.code"
                    label="Code"
                    required
                    :error="majorFormErrors.code"
                    :error-messages="majorFormErrors.code ? 'Code is required' : ''"
                    @input="majorFormErrors.code = false"
                  ></v-text-field>
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="editedMajor.description"
                    label="Description"
                    required
                    :error="majorFormErrors.description"
                    :error-messages="
                      majorFormErrors.description ? 'Description is required' : ''
                    "
                    @input="majorFormErrors.description = false"
                  ></v-text-field>
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="editedMajor.type"
                    label="Type"
                    maxlength="10"
                    counter="10"
                    clearable
                  ></v-text-field>
                </v-col>
              </v-row>
            </v-container>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn color="blue darken-1" text @click="closeMajorDialog" class="dialog-cancel">Cancel</v-btn>
            <v-btn
              color="blue darken-1"
              text
              @click="saveMajor"
              :disabled="!isMajorFormValid"
              class="dialog-save"
            >
              Save
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <v-dialog v-model="deleteDialog" max-width="400px">
        <v-card>
          <v-card-title class="text-h5">Delete Major Outcome</v-card-title>
          <v-card-text>
            Are you sure you want to delete this major outcome? This action cannot be undone.
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn color="grey darken-1" text @click="deleteDialog = false" class="dialog-cancel">Cancel</v-btn>
            <v-btn color="error" text @click="confirmDelete">Delete</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
    </v-container>
  </div>
</template>

<style scoped>
.v-data-table :deep(th) {
  font-weight: bold !important;
}
</style>
