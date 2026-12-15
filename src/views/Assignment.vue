<script setup>
import { ref, computed, watch, onMounted } from "vue";
import AssignmentServices from "../services/assignmentServices";
import DepartmentServices from "../services/departmentServices";
import CourseServices from "../services/courseServices";
import MajorServices from "../services/majorServices";
import MajorOutcomeServices from "../services/majorOutcomeServices";
import UniversityOutcomeServices from "../services/universityOutcomeServices";
import SemesterServices from "../services/semesterServices";
import AssignmentGradeServices from "../services/assignmentGradeServices";
import UserServices from "../services/userServices";
import Utils from "../config/utils";
import { isChairOfDepartment } from "../utils/departmentAccess";

const dialog = ref(false);
const deleteDialog = ref(false);
const testDialog = ref(false);
const itemToDelete = ref(null);
const deleteGradeCount = ref(0);
const loadingDeleteInfo = ref(false);
const itemToTest = ref(null);
const testSemesterId = ref(null);
const testResult = ref(null);
const testError = ref("");
const testing = ref(false);
const loading = ref(false);
const loadingDepartments = ref(false);
const loadingSemesters = ref(false);
const semesters = ref([]);
const assignments = ref([]);
const departments = ref([]);
const courses = ref([]);
const majors = ref([]);
const majorOutcomes = ref([]);
const universityOutcomes = ref([]);
const selectedDepartmentId = ref(null);
const outcomeSource = ref("degree");
const addMajorId = ref(null);
const addMajorOutcomeId = ref(null);
const linkedMajorOutcomeIds = ref([]);
const user = ref(null);

const outcomeSourceOptions = [
  { label: "Degree", value: "degree" },
  { label: "University", value: "university" },
];

const hasRole = (roleName) => {
  const roles = user.value?.roles;
  if (!Array.isArray(roles)) return false;
  return roles.some((role) => (role.name || "").toLowerCase() === roleName);
};

const isDepartmentChair = computed(() => hasRole("department chair"));
const isDean = computed(() => hasRole("dean"));

const visibleDepartments = computed(() => {
  const userId = Number(user.value?.id || user.value?.userId);
  if (isDepartmentChair.value) {
    return departments.value.filter((department) => isChairOfDepartment(department, userId));
  }
  if (isDean.value) {
    return departments.value.filter(
      (department) => Number(department.college?.deanUserId) === userId
    );
  }
  return departments.value;
});

const restrictsDepartments = computed(() => isDean.value || isDepartmentChair.value);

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

const courseLabel = (course) => {
  if (!course) return "";
  return course.description ? `${course.number} - ${course.description}` : course.number;
};

const outcomeLabel = (outcome) => {
  if (!outcome) return "";
  return `${outcome.number} - ${outcome.name}`;
};

const degreeLabel = (major) => {
  if (!major) return "";
  const type = major.type ? ` (${major.type})` : "";
  return `${major.description || ""}${type}`;
};

const majorOutcomeLabel = (outcome) => {
  if (!outcome) return "";
  const major = outcome.major;
  const degree = degreeLabel(major);
  const base = outcomeLabel(outcome);
  return degree ? `${degree}: ${base}` : base;
};

const assignmentMajorOutcomes = (item) => {
  if (!item) return [];
  if (Array.isArray(item.majorOutcomes) && item.majorOutcomes.length) {
    return item.majorOutcomes;
  }
  if (item.majorOutcome) return [item.majorOutcome];
  return [];
};

const assignmentOutcomeLabel = (item) => {
  if (!item) return "";
  const outcomes = assignmentMajorOutcomes(item);
  if (outcomes.length) return outcomes.map(majorOutcomeLabel).join("; ");
  return outcomeLabel(item.universityOutcome);
};

const filteredAssignments = computed(() => {
  if (!selectedDepartmentId.value) return [];
  return assignments.value.filter(
    (assignment) =>
      Number(assignment.departmentId ?? assignment.department?.id) === Number(selectedDepartmentId.value)
  );
});

const editedIndex = ref(-1);
const editedItem = ref({
  departmentId: null,
  courseId: null,
  name: "",
  totalPoints: null,
  description: "",
  coreAssessment: false,
  universityOutcomeId: null,
});
const defaultItem = {
  departmentId: null,
  courseId: null,
  name: "",
  totalPoints: null,
  description: "",
  coreAssessment: false,
  universityOutcomeId: null,
};

const formErrors = ref({
  courseId: false,
  name: false,
  totalPoints: false,
  description: false,
  majorOutcomeIds: false,
  universityOutcomeId: false,
  addMajorId: false,
  addMajorOutcomeId: false,
});

const hasTotalPoints = computed(() => {
  const value = editedItem.value.totalPoints;
  if (value === "" || value == null) return false;
  return Number.isFinite(Number(value));
});

const isFormValid = computed(() => {
  const baseValid = Boolean(
    editedItem.value.departmentId &&
      editedItem.value.courseId &&
      editedItem.value.name &&
      hasTotalPoints.value &&
      String(editedItem.value.description || "").trim()
  );
  if (!baseValid) return false;
  if (editedItem.value.coreAssessment || outcomeSource.value === "university") {
    return Boolean(editedItem.value.universityOutcomeId);
  }
  return linkedMajorOutcomeIds.value.length > 0;
});

const majorsForDepartment = computed(() => {
  const departmentId = Number(editedItem.value.departmentId);
  if (!departmentId) return [];
  return majors.value.filter(
    (major) => Number(major.departmentId ?? major.department?.id) === departmentId
  );
});

const outcomesForAddDegree = computed(() => {
  const majorId = Number(addMajorId.value);
  if (!majorId) return [];
  return majorOutcomes.value.filter((outcome) => Number(outcome.majorId ?? outcome.major?.id) === majorId);
});

const linkedMajorOutcomes = computed(() =>
  linkedMajorOutcomeIds.value
    .map((id) => majorOutcomes.value.find((outcome) => Number(outcome.id) === Number(id)))
    .filter(Boolean)
    .map((outcome) => ({
      id: Number(outcome.id),
      degree: degreeLabel(outcome.major),
      outcome: outcomeLabel(outcome),
      description: outcome.description || "",
    }))
);

const canAddMajorOutcomeLink = computed(
  () => Boolean(addMajorId.value && addMajorOutcomeId.value)
);

const universityOutcomesForDepartment = computed(() => {
  const department = departments.value.find(
    (item) => item.id === Number(editedItem.value.departmentId)
  );
  const universityId = Number(department?.universityId || department?.university?.id);
  if (!universityId) return [];
  return universityOutcomes.value.filter(
    (outcome) =>
      Number(outcome.universityId) === universityId &&
      String(outcome.level || "").toLowerCase() === "undergraduate"
  );
});

const headers = [
  { title: "Course", key: "course", sortable: true },
  { title: "Name", key: "name", sortable: true },
  { title: "Total Points", key: "totalPoints", sortable: true },
  { title: "Description", key: "description", sortable: true },
  { title: "Core Assessment", key: "coreAssessment", sortable: true },
  {
    title: "Outcome",
    key: "outcome",
    sortable: true,
    value: (item) => assignmentOutcomeLabel(item),
  },
  { title: "Actions", key: "actions", sortable: false, width: "120px" },
];

const formTitle = computed(() => {
  return editedIndex.value === -1 ? "New Assignment" : "Edit Assignment";
});

const initialize = () => {
  loading.value = true;
  AssignmentServices.getAll()
    .then((response) => {
      assignments.value = response.data;
    })
    .catch((error) => {
      console.error("Error fetching assignments:", error);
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

  CourseServices.getAllCourses()
    .then((response) => {
      courses.value = response.data;
    })
    .catch((error) => {
      console.error("Error fetching courses:", error);
    });

  MajorServices.getAllMajors()
    .then((response) => {
      majors.value = response.data || [];
    })
    .catch((error) => {
      console.error("Error fetching majors:", error);
    });

  MajorOutcomeServices.getAll()
    .then((response) => {
      majorOutcomes.value = response.data || [];
    })
    .catch((error) => {
      console.error("Error fetching major outcomes:", error);
    })
    .finally(() => {
      loading.value = false;
    });

  UniversityOutcomeServices.getAll()
    .then((response) => {
      universityOutcomes.value = response.data || [];
    })
    .catch((error) => {
      console.error("Error fetching university outcomes:", error);
    });

  loadingSemesters.value = true;
  SemesterServices.getAll()
    .then((response) => {
      semesters.value = response.data || [];
    })
    .catch((error) => {
      console.error("Error fetching semesters:", error);
    })
    .finally(() => {
      loadingSemesters.value = false;
    });
};

const resetOutcomeSelections = () => {
  editedItem.value.universityOutcomeId = null;
  linkedMajorOutcomeIds.value = [];
  addMajorId.value = null;
  addMajorOutcomeId.value = null;
};

const editItem = (item) => {
  editedIndex.value = assignments.value.indexOf(item);
  editedItem.value = Object.assign({}, item);
  editedItem.value.coreAssessment = Boolean(item.coreAssessment);
  const outcomes = assignmentMajorOutcomes(item);
  linkedMajorOutcomeIds.value = outcomes.map((outcome) => Number(outcome.id));
  addMajorId.value = null;
  addMajorOutcomeId.value = null;
  if (item.coreAssessment) {
    outcomeSource.value = "university";
  } else if (outcomes.length) {
    outcomeSource.value = "degree";
  } else if (item.universityOutcomeId) {
    outcomeSource.value = "university";
  } else {
    outcomeSource.value = "degree";
  }
  dialog.value = true;
};

const deleteItem = (item) => {
  itemToDelete.value = item;
  deleteGradeCount.value = 0;
  loadingDeleteInfo.value = true;
  deleteDialog.value = true;
  AssignmentGradeServices.getAll({ assignmentId: item.id })
    .then((response) => {
      deleteGradeCount.value = Array.isArray(response.data) ? response.data.length : 0;
    })
    .catch((error) => {
      console.error("Error checking assignment grades:", error);
      deleteGradeCount.value = 0;
    })
    .finally(() => {
      loadingDeleteInfo.value = false;
    });
};

const openTestDialog = (item) => {
  itemToTest.value = item;
  testSemesterId.value = null;
  testResult.value = null;
  testError.value = "";
  testing.value = false;
  testDialog.value = true;
};

const closeTestDialog = () => {
  testDialog.value = false;
  itemToTest.value = null;
  testSemesterId.value = null;
  testResult.value = null;
  testError.value = "";
  testing.value = false;
};

const runAssignmentTest = () => {
  if (!itemToTest.value?.id || !testSemesterId.value) return;
  testing.value = true;
  testResult.value = null;
  testError.value = "";
  AssignmentServices.testInSemester(itemToTest.value.id, testSemesterId.value)
    .then((response) => {
      testResult.value = response.data || null;
    })
    .catch((error) => {
      console.error("Error testing assignment:", error);
      testError.value =
        error.response?.data?.message || error.message || "Unable to test assignment.";
    })
    .finally(() => {
      testing.value = false;
    });
};

const confirmDelete = () => {
  const index = assignments.value.indexOf(itemToDelete.value);
  AssignmentServices.delete(itemToDelete.value.id)
    .then(() => {
      assignments.value.splice(index, 1);
      deleteDialog.value = false;
      itemToDelete.value = null;
      deleteGradeCount.value = 0;
    })
    .catch((error) => {
      console.error("Error deleting assignment:", error);
    });
};

const closeDeleteDialog = () => {
  deleteDialog.value = false;
  itemToDelete.value = null;
  deleteGradeCount.value = 0;
  loadingDeleteInfo.value = false;
};

const close = () => {
  dialog.value = false;
  editedItem.value = Object.assign({}, defaultItem);
  editedIndex.value = -1;
  outcomeSource.value = "degree";
  resetOutcomeSelections();
};

const save = () => {
  const isCore = Boolean(editedItem.value.coreAssessment);
  const useDegree = !isCore && outcomeSource.value === "degree";
  const payload = {
    departmentId: editedIndex.value > -1 ? editedItem.value.departmentId : selectedDepartmentId.value,
    courseId: editedItem.value.courseId,
    name: editedItem.value.name,
    totalPoints: Number(editedItem.value.totalPoints),
    description: String(editedItem.value.description || "").trim(),
    coreAssessment: isCore,
    majorOutcomeIds: useDegree ? [...linkedMajorOutcomeIds.value] : [],
    universityOutcomeId: useDegree ? null : editedItem.value.universityOutcomeId || null,
  };

  if (editedIndex.value > -1) {
    AssignmentServices.update(editedItem.value.id, payload)
      .then((response) => {
        Object.assign(assignments.value[editedIndex.value], response.data);
        close();
      })
      .catch((error) => {
        console.error("Error updating assignment:", error);
      });
  } else {
    AssignmentServices.create(payload)
      .then((response) => {
        assignments.value.push(response.data);
        close();
      })
      .catch((error) => {
        console.error("Error creating assignment:", error);
      });
  }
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

const onCoreAssessmentChange = (value) => {
  resetOutcomeSelections();
  if (value) outcomeSource.value = "university";
  else outcomeSource.value = "degree";
};

const onOutcomeSourceChange = () => {
  editedItem.value.universityOutcomeId = null;
  linkedMajorOutcomeIds.value = [];
  addMajorId.value = null;
  addMajorOutcomeId.value = null;
  formErrors.value.majorOutcomeIds = false;
};

const onAddDegreeChange = () => {
  addMajorOutcomeId.value = null;
  formErrors.value.addMajorId = false;
};

const addMajorOutcomeLink = () => {
  const outcomeId = Number(addMajorOutcomeId.value);
  if (!Number.isFinite(outcomeId)) {
    formErrors.value.addMajorOutcomeId = true;
    return;
  }
  if (!linkedMajorOutcomeIds.value.includes(outcomeId)) {
    linkedMajorOutcomeIds.value = [...linkedMajorOutcomeIds.value, outcomeId];
  }
  formErrors.value.majorOutcomeIds = false;
  addMajorId.value = null;
  addMajorOutcomeId.value = null;
};

const removeMajorOutcomeLink = (outcomeId) => {
  linkedMajorOutcomeIds.value = linkedMajorOutcomeIds.value.filter(
    (id) => Number(id) !== Number(outcomeId)
  );
};

const openDialog = () => {
  if (!selectedDepartmentId.value) return;
  editedItem.value = Object.assign({}, defaultItem);
  editedItem.value.departmentId = selectedDepartmentId.value;
  editedIndex.value = -1;
  outcomeSource.value = "degree";
  resetOutcomeSelections();
  dialog.value = true;
};

watch(
  () => editedItem.value.departmentId,
  () => {
    if (!dialog.value) return;
    const validIds = new Set(
      majorsForDepartment.value.flatMap((major) =>
        majorOutcomes.value
          .filter((outcome) => Number(outcome.majorId ?? outcome.major?.id) === Number(major.id))
          .map((outcome) => Number(outcome.id))
      )
    );
    linkedMajorOutcomeIds.value = linkedMajorOutcomeIds.value.filter((id) => validIds.has(Number(id)));
    if (
      addMajorId.value &&
      !majorsForDepartment.value.some((major) => Number(major.id) === Number(addMajorId.value))
    ) {
      addMajorId.value = null;
      addMajorOutcomeId.value = null;
    }
  }
);

onMounted(async () => {
  await ensureUser();
  initialize();
});
</script>

<template>
  <div>
    <v-container>
      <v-toolbar>
        <v-toolbar-title>Manage Assignments</v-toolbar-title>
        <v-spacer></v-spacer>
        <v-btn color="primary" :disabled="!selectedDepartmentId" @click="openDialog()">Add Assignment</v-btn>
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
      </v-row>

      <v-card>
        <v-card-title>Assignments</v-card-title>
        <v-card-text>
          <v-data-table
            :headers="headers"
            :items="filteredAssignments"
            :loading="loading"
          >
            <template v-slot:[`item.course`]="{ item }">
              {{ courseLabel(item.course) || "N/A" }}
            </template>
            <template v-slot:[`item.coreAssessment`]="{ item }">
              {{ item.coreAssessment ? "Yes" : "" }}
            </template>
            <template v-slot:[`item.outcome`]="{ item }">
              {{ assignmentOutcomeLabel(item) }}
            </template>
            <template v-slot:item.actions="{ item }">
              <div class="assignment-actions">
                <v-tooltip text="Edit" location="top">
                  <template #activator="{ props }">
                    <v-icon v-bind="props" small class="mr-2" @click="editItem(item)">
                      mdi-pencil
                    </v-icon>
                  </template>
                </v-tooltip>
                <v-tooltip text="Test" location="top">
                  <template #activator="{ props }">
                    <v-icon v-bind="props" small class="mr-2" @click="openTestDialog(item)">
                      mdi-flask-outline
                    </v-icon>
                  </template>
                </v-tooltip>
                <v-tooltip text="Delete" location="top">
                  <template #activator="{ props }">
                    <v-icon v-bind="props" small @click="deleteItem(item)">
                      mdi-delete
                    </v-icon>
                  </template>
                </v-tooltip>
              </div>
            </template>
          </v-data-table>
        </v-card-text>
      </v-card>

      <v-dialog v-model="dialog" max-width="640px">
        <v-card>
          <v-card-title class="d-flex flex-column align-start">
            <span class="text-h5">{{ formTitle }}</span>
            <span v-if="selectedDepartment" class="text-body-1 mt-1">
              {{ departmentLabel(selectedDepartment) }}
            </span>
          </v-card-title>

          <v-card-text>
            <v-container>
              <v-row>
                <v-col cols="12">
                  <v-autocomplete
                    v-model="editedItem.courseId"
                    :items="courses"
                    :item-title="courseLabel"
                    item-value="id"
                    label="Course"
                    required
                    :error="formErrors.courseId"
                    :error-messages="formErrors.courseId ? 'Course is required' : ''"
                    @update:model-value="formErrors.courseId = false"
                    clearable
                  ></v-autocomplete>
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="editedItem.name"
                    label="Name"
                    required
                    :error="formErrors.name"
                    :error-messages="formErrors.name ? 'Name is required' : ''"
                    hint="This must exactly match a Canvas assignment name in sections of this course."
                    persistent-hint
                    @input="formErrors.name = false"
                  ></v-text-field>
                </v-col>
                <v-col cols="12" sm="6">
                  <v-text-field
                    v-model="editedItem.totalPoints"
                    label="Total Points"
                    type="number"
                    required
                    :error="formErrors.totalPoints"
                    :error-messages="formErrors.totalPoints ? 'Total Points is required' : ''"
                    @update:model-value="formErrors.totalPoints = false"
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
                  <v-checkbox
                    v-model="editedItem.coreAssessment"
                    label="Core Assessment"
                    @update:model-value="onCoreAssessmentChange"
                  ></v-checkbox>
                </v-col>

                <template v-if="editedItem.coreAssessment">
                  <v-col cols="12">
                    <v-autocomplete
                      v-model="editedItem.universityOutcomeId"
                      :items="universityOutcomesForDepartment"
                      :item-title="outcomeLabel"
                      item-value="id"
                      label="University Learning Outcome"
                      required
                      :error="formErrors.universityOutcomeId"
                      :error-messages="
                        formErrors.universityOutcomeId
                          ? 'University Learning Outcome is required'
                          : ''
                      "
                      :disabled="!editedItem.departmentId"
                      clearable
                      @update:model-value="formErrors.universityOutcomeId = false"
                    ></v-autocomplete>
                  </v-col>
                </template>

                <template v-else>
                  <v-col cols="12">
                    <v-radio-group
                      v-model="outcomeSource"
                      inline
                      label="Outcome Type"
                      @update:model-value="onOutcomeSourceChange"
                    >
                      <v-radio
                        v-for="option in outcomeSourceOptions"
                        :key="option.value"
                        :label="option.label"
                        :value="option.value"
                      ></v-radio>
                    </v-radio-group>
                  </v-col>

                  <v-col v-if="outcomeSource === 'university'" cols="12">
                    <v-autocomplete
                      v-model="editedItem.universityOutcomeId"
                      :items="universityOutcomesForDepartment"
                      :item-title="outcomeLabel"
                      item-value="id"
                      label="University Learning Outcome"
                      required
                      :error="formErrors.universityOutcomeId"
                      :error-messages="
                        formErrors.universityOutcomeId
                          ? 'University Learning Outcome is required'
                          : ''
                      "
                      :disabled="!editedItem.departmentId"
                      clearable
                      @update:model-value="formErrors.universityOutcomeId = false"
                    ></v-autocomplete>
                  </v-col>

                  <template v-else>
                    <v-col cols="12">
                      <div class="text-subtitle-2 mb-1">Degree Outcome Assignments</div>
                      <v-alert
                        v-if="formErrors.majorOutcomeIds"
                        type="error"
                        density="compact"
                        variant="tonal"
                        class="mb-2"
                      >
                        Add at least one degree outcome.
                      </v-alert>
                      <div v-if="linkedMajorOutcomes.length" class="outcome-link-list mb-3">
                        <div class="outcome-link-header">
                          <div class="outcome-link-degree">Degree</div>
                          <div class="outcome-link-outcome">Outcome</div>
                          <div class="outcome-link-actions"></div>
                        </div>
                        <div
                          v-for="link in linkedMajorOutcomes"
                          :key="link.id"
                          class="outcome-link-row"
                        >
                          <div class="outcome-link-degree wrap-text">{{ link.degree }}</div>
                          <div class="outcome-link-outcome">
                            <div class="wrap-text">{{ link.outcome }}</div>
                            <div v-if="link.description" class="text-caption wrap-text mt-1">
                              {{ link.description }}
                            </div>
                          </div>
                          <div class="outcome-link-actions">
                            <v-btn
                              icon
                              variant="text"
                              size="small"
                              aria-label="Remove degree outcome"
                              @click="removeMajorOutcomeLink(link.id)"
                            >
                              <v-icon size="small">mdi-delete</v-icon>
                            </v-btn>
                          </div>
                        </div>
                      </div>
                      <div v-else class="text-caption mb-3">
                        No degree outcomes linked yet.
                      </div>
                    </v-col>
                    <v-col cols="12" md="5">
                      <v-autocomplete
                        v-model="addMajorId"
                        :items="majorsForDepartment"
                        :item-title="degreeLabel"
                        item-value="id"
                        label="Degree"
                        :error="formErrors.addMajorId"
                        :disabled="!editedItem.departmentId"
                        clearable
                        @update:model-value="onAddDegreeChange"
                      ></v-autocomplete>
                    </v-col>
                    <v-col cols="12" md="5">
                      <v-autocomplete
                        v-model="addMajorOutcomeId"
                        :items="outcomesForAddDegree"
                        :item-title="outcomeLabel"
                        item-value="id"
                        label="Degree Outcome"
                        :error="formErrors.addMajorOutcomeId"
                        :disabled="!addMajorId"
                        clearable
                        @update:model-value="formErrors.addMajorOutcomeId = false"
                      ></v-autocomplete>
                    </v-col>
                    <v-col cols="12" md="2" class="d-flex align-center">
                      <v-btn
                        color="primary"
                        variant="outlined"
                        block
                        :disabled="!canAddMajorOutcomeLink"
                        @click="addMajorOutcomeLink"
                      >
                        Add
                      </v-btn>
                    </v-col>
                  </template>
                </template>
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
               class="dialog-save">Save</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <v-dialog v-model="deleteDialog" max-width="440px">
        <v-card>
          <v-card-title class="text-h5">Delete Assignment</v-card-title>
          <v-card-text>
            <div v-if="itemToDelete" class="mb-2">
              <strong>{{ itemToDelete.name }}</strong>
            </div>
            <div>Are you sure you want to delete this assignment? This action cannot be undone.</div>
            <v-progress-linear
              v-if="loadingDeleteInfo"
              indeterminate
              class="mt-3"
              color="primary"
            ></v-progress-linear>
            <v-alert
              v-else-if="deleteGradeCount > 0"
              type="warning"
              density="compact"
              variant="tonal"
              class="mt-3"
            >
              This assignment has {{ deleteGradeCount }} grade{{ deleteGradeCount === 1 ? "" : "s" }}
              pulled from Canvas. Deleting it will also remove those grades.
            </v-alert>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn color="grey darken-1" text @click="closeDeleteDialog" class="dialog-cancel">Cancel</v-btn>
            <v-btn color="error" text :disabled="loadingDeleteInfo" @click="confirmDelete">Delete</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <v-dialog v-model="testDialog" max-width="480px" persistent>
        <v-card>
          <v-card-title class="text-h5">Test Assignment</v-card-title>
          <v-card-text>
            <div v-if="itemToTest" class="mb-3">
              <div class="text-subtitle-1">{{ itemToTest.name }}</div>
              <div class="text-caption">{{ courseLabel(itemToTest.course) }}</div>
            </div>
            <v-select
              v-model="testSemesterId"
              :items="semesters"
              item-title="name"
              item-value="id"
              label="Semester"
              :loading="loadingSemesters"
              clearable
              @update:model-value="testResult = null; testError = ''"
            ></v-select>
            <v-alert v-if="testError" type="error" density="compact" variant="tonal" class="mt-2">
              {{ testError }}
            </v-alert>
            <v-alert
              v-else-if="testResult"
              :type="testResult.found ? 'success' : 'warning'"
              density="compact"
              variant="tonal"
              class="mt-2"
            >
              <template v-if="testResult.found">
                <div>{{ testResult.sectionCount }} section{{ testResult.sectionCount === 1 ? "" : "s" }} with this assignment</div>
                <div>{{ testResult.studentCount }} student{{ testResult.studentCount === 1 ? "" : "s" }} total</div>
              </template>
              <template v-else>
                Not found
              </template>
            </v-alert>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn
              class="assignment-test-dialog-btn"
              variant="outlined"
              :disabled="!testSemesterId || testing"
              :loading="testing"
              @click="runAssignmentTest"
            >
              Test
            </v-btn>
            <v-btn class="dialog-cancel" @click="closeTestDialog">Close</v-btn>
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

.assignment-actions {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  white-space: nowrap;
}

.outcome-link-list {
  border: 1px solid #707070;
}

.outcome-link-header,
.outcome-link-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) 40px;
  gap: 12px;
  align-items: start;
  padding: 8px 12px;
}

.outcome-link-header {
  font-weight: 700;
  border-bottom: 1px solid #707070;
}

.outcome-link-row + .outcome-link-row {
  border-top: 1px solid #d0d0d0;
}

.outcome-link-actions {
  display: flex;
  justify-content: flex-end;
}

.wrap-text {
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.assignment-test-dialog-btn {
  border: 1px solid #811429 !important;
  color: #811429 !important;
  background: #ffffff !important;
}
</style>
