/**
 * Centralized in-memory state store for VinTask client (v0.5.0 full-stack).
 */

import { FALLBACK_COURSE } from '../config/courses.js';

const DEFAULT_FILTERS = Object.freeze({
    selectedMatkulFilter: 'ALL',
    selectedStatusFilter: 'ALL',
    searchKeyword: ''
});

const state = {
    courses: [],
    tasks: [],
    currentUser: null,
    selectedMatkulFilter: DEFAULT_FILTERS.selectedMatkulFilter,
    selectedStatusFilter: DEFAULT_FILTERS.selectedStatusFilter,
    searchKeyword: DEFAULT_FILTERS.searchKeyword
};

export function getState() {
    return state;
}

export function getCourses() {
    return state.courses;
}

export function setCourses(courses) {
    state.courses = Array.isArray(courses) ? courses : [];
}

export function findStoreCourseById(courseId) {
    return state.courses.find((c) => c.id === courseId) || FALLBACK_COURSE;
}

export function getTasks() {
    return state.tasks;
}

export function setTasks(tasks) {
    state.tasks = Array.isArray(tasks) ? tasks : [];
}

export function getCurrentUser() {
    return state.currentUser;
}

export function setCurrentUser(user) {
    state.currentUser = user || null;
}

export function getFilters() {
    return {
        matkulId: state.selectedMatkulFilter,
        status: state.selectedStatusFilter,
        searchKeyword: state.searchKeyword
    };
}

export function setMatkulFilterState(matkulId) {
    state.selectedMatkulFilter = matkulId || 'ALL';
}

export function setStatusFilterState(status) {
    state.selectedStatusFilter = status || 'ALL';
}

export function setSearchKeywordState(keyword) {
    state.searchKeyword = typeof keyword === 'string' ? keyword : '';
}

export function resetFiltersState() {
    state.selectedMatkulFilter = DEFAULT_FILTERS.selectedMatkulFilter;
    state.selectedStatusFilter = DEFAULT_FILTERS.selectedStatusFilter;
    state.searchKeyword = DEFAULT_FILTERS.searchKeyword;
}

export function clearSessionDataState() {
    state.currentUser = null;
    state.tasks = [];
    state.courses = [];
    resetFiltersState();
}
