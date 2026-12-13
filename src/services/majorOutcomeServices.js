import apiClient from "./services.js";

export default {
  getAll() {
    return apiClient.get(`/majorOutcomes`);
  },
  getByMajorId(majorId) {
    return apiClient.get(`/majorOutcomes/major/${majorId}`);
  },
  getByDepartmentId(departmentId) {
    return apiClient.get(`/majorOutcomes/department/${departmentId}`);
  },
  get(id) {
    return apiClient.get(`/majorOutcomes/${id}`);
  },
  create(data) {
    return apiClient.post(`/majorOutcomes`, data);
  },
  update(id, data) {
    return apiClient.put(`/majorOutcomes/${id}`, data);
  },
  delete(id) {
    return apiClient.delete(`/majorOutcomes/${id}`);
  },
};
