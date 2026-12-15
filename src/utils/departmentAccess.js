export const chairName = (chair) => {
  if (!chair) return "";
  return `${chair.lName || ""}, ${chair.fName || ""}`.replace(/^,\s*|,\s*$/g, "").trim();
};

export const chairsLabel = (department) => {
  const chairs = departmentChairs(department);
  if (!chairs.length) return "";
  return chairs.map(chairName).filter(Boolean).join("; ");
};

export const departmentChairs = (department) => {
  if (!department) return [];
  if (Array.isArray(department.chairs) && department.chairs.length) {
    return department.chairs;
  }
  if (department.chair) return [department.chair];
  return [];
};

export const isChairOfDepartment = (department, userId) => {
  const id = Number(userId);
  if (!Number.isFinite(id)) return false;
  const chairs = departmentChairs(department);
  if (chairs.length) {
    return chairs.some((chair) => Number(chair.id) === id);
  }
  return Number(department?.chairUserId) === id;
};
