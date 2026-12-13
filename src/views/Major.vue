<script setup>
import { ref, computed, onMounted } from "vue";
import MajorServices from "../services/majorServices";
import DepartmentServices from "../services/departmentServices";

const dialog = ref(false);
const deleteDialog = ref(false);
const itemToDelete = ref(null);
const loading = ref(false);
const majors = ref([]);
const departments = ref([]);
const departmentFilter = ref("");

const departmentLabel = (department) => {
  if (!department) return "";
  return department.name || "";
};

const filteredMajors = computed(() => {
  if (!departmentFilter.value) return majors.value;
  const query = departmentFilter.value.toLowerCase();
  return majors.value.filter((major) =>
    major.department?.name?.toLowerCase().includes(query)
  );
});

const editedIndex = ref(-1);
const editedItem = ref({
  departmentId: null,
  code: "",
  description: "",
  type: "",
});
const defaultItem = {
  departmentId: null,
  code: "",
  description: "",
  type: "",
};

const formErrors = ref({
  code: false,
  description: false,
});

const isFormValid = computed(() => {
  return Boolean(editedItem.value.code && editedItem.value.description);
});

const headers = [
  { title: "Department", key: "department.name", sortable: true },
  { title: "Code", key: "code", sortable: true },
  { title: "Description", key: "description", sortable: true },
  { title: "Type", key: "type", sortable: true },
  { title: "Actions", key: "actions", sortable: false },
];

const formTitle = computed(() => {
  return editedIndex.value === -1 ? "New Degree" : "Edit Degree";
});

const initialize = () => {
  loading.value = true;
  MajorServices.getAllMajors()
    .then((response) => {
      majors.value = response.data || [];
    })
    .catch((error) => {
      console.error("Error fetching majors:", error);
    });

  DepartmentServices.getAll()
    .then((response) => {
      departments.value = response.data || [];
    })
    .catch((error) => {
      console.error("Error fetching departments:", error);
    })
    .finally(() => {
      loading.value = false;
    });
};

const editItem = (item) => {
  editedIndex.value = majors.value.indexOf(item);
  editedItem.value = Object.assign({}, item);
  dialog.value = true;
};

const deleteItem = (item) => {
  itemToDelete.value = item;
  deleteDialog.value = true;
};

const confirmDelete = () => {
  const index = majors.value.indexOf(itemToDelete.value);
  MajorServices.deleteMajor(itemToDelete.value.id)
    .then(() => {
      majors.value.splice(index, 1);
      deleteDialog.value = false;
      itemToDelete.value = null;
    })
    .catch((error) => {
      console.error("Error deleting major:", error);
    });
};

const close = () => {
  dialog.value = false;
  editedItem.value = Object.assign({}, defaultItem);
  editedIndex.value = -1;
};

const save = () => {
  const payload = {
    departmentId: editedItem.value.departmentId || null,
    code: editedItem.value.code,
    description: editedItem.value.description,
    type: editedItem.value.type ? String(editedItem.value.type).slice(0, 10) : null,
  };

  if (editedIndex.value > -1) {
    MajorServices.updateMajor(editedItem.value.id, payload)
      .then((response) => {
        Object.assign(majors.value[editedIndex.value], response.data);
        close();
      })
      .catch((error) => {
        console.error("Error updating major:", error);
      });
  } else {
    MajorServices.createMajor(payload)
      .then((response) => {
        majors.value.push(response.data);
        close();
      })
      .catch((error) => {
        console.error("Error creating major:", error);
      });
  }
};

const openDialog = () => {
  editedItem.value = Object.assign({}, defaultItem);
  editedIndex.value = -1;
  dialog.value = true;
};

onMounted(() => {
  initialize();
});
</script>

<template>
  <div>
    <v-container>
      <v-toolbar>
        <v-toolbar-title>Manage Degrees</v-toolbar-title>
        <v-spacer></v-spacer>
        <v-btn color="primary" @click="openDialog()">Add Degree</v-btn>
      </v-toolbar>
      <br />

      <v-row>
        <v-col cols="12" sm="6" md="4">
          <v-text-field
            v-model="departmentFilter"
            label="Filter by Department Name"
            prepend-icon="mdi-magnify"
            clearable
          ></v-text-field>
        </v-col>
      </v-row>

      <v-card>
        <v-card-title>Degrees</v-card-title>
        <v-card-text>
          <v-data-table
            :headers="headers"
            :items="filteredMajors"
            :loading="loading"
          >
            <template v-slot:[`item.department.name`]="{ item }">
              {{ departmentLabel(item.department) || "" }}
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

      <v-dialog v-model="dialog" max-width="500px">
        <v-card>
          <v-card-title>
            <span class="text-h5">{{ formTitle }}</span>
          </v-card-title>

          <v-card-text>
            <v-container>
              <v-row>
                <v-col cols="12">
                  <v-autocomplete
                    v-model="editedItem.departmentId"
                    :items="departments"
                    :item-title="departmentLabel"
                    item-value="id"
                    label="Department"
                    clearable
                  ></v-autocomplete>
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="editedItem.code"
                    label="Code"
                    required
                    :error="formErrors.code"
                    :error-messages="formErrors.code ? 'Code is required' : ''"
                    @input="formErrors.code = false"
                  ></v-text-field>
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="editedItem.description"
                    label="Description"
                    required
                    :error="formErrors.description"
                    :error-messages="
                      formErrors.description ? 'Description is required' : ''
                    "
                    @input="formErrors.description = false"
                  ></v-text-field>
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="editedItem.type"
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

      <v-dialog v-model="deleteDialog" max-width="400px">
        <v-card>
          <v-card-title class="text-h5">Delete Degree</v-card-title>
          <v-card-text>
            Are you sure you want to delete this degree? This action cannot be undone.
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
