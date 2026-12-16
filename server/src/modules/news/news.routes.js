/**
 * MediVault – Global Health News & Updates Routes
 * Available to both Patients and Doctors (and authenticated hospital staff).
 */
import Joi from 'joi';
import { Router } from 'express';
import newsService, { NEWS_CATEGORIES } from './news.service.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';

const NEWS_ROLES = [
  'PATIENT',
  'DOCTOR',
  'HOSPITAL_ADMIN',
  'LAB_PROFESSIONAL',
  'RADIOLOGY_PROFESSIONAL',
  'OTHER_PROFESSIONAL',
  'SUPER_ADMIN',
];

const listNewsSchema = Joi.object({
  category: Joi.string().trim().allow('').optional(),
  q: Joi.string().trim().max(200).allow('').optional(),
  officialOnly: Joi.boolean().default(false),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(30).default(12),
  refresh: Joi.boolean().default(false),
});

const bookmarkSchema = Joi.object({
  url: Joi.string().uri().max(1000).required(),
  title: Joi.string().trim().min(2).max(500).required(),
  summary: Joi.string().trim().max(2000).allow(null, '').optional(),
  category: Joi.string().trim().max(120).default('World Health News'),
  sourceName: Joi.string().trim().max(200).required(),
  imageUrl: Joi.string().uri().max(1000).allow(null, '').optional(),
  publishedAt: Joi.string().allow(null, '').optional(),
  isOfficial: Joi.boolean().default(false),
});

const aiSummarySchema = Joi.object({
  title: Joi.string().trim().min(2).max(500).required(),
  summary: Joi.string().trim().max(3000).allow(null, '').optional(),
  sourceName: Joi.string().trim().max(200).required(),
  publishedAt: Joi.string().allow(null, '').optional(),
  url: Joi.string().uri().max(1000).required(),
  targetLanguage: Joi.string()
    .valid(
      'English',
      'Kannada',
      'Hindi',
      'Tamil',
      'Telugu',
      'Malayalam',
      'Marathi',
      'Bengali',
      'Gujarati',
      'Spanish',
      'French'
    )
    .default('English'),
});

const getCategories = asyncHandler(async (req, res) => {
  return ApiResponse.success(res, NEWS_CATEGORIES, 'Health news categories retrieved');
});

const getNewsFeed = asyncHandler(async (req, res) => {
  const result = await newsService.getNews(req.query);
  return ApiResponse.success(res, result, 'Global health news retrieved successfully');
});

const getAlerts = asyncHandler(async (req, res) => {
  const alerts = await newsService.getOfficialAlerts(req.query.refresh === 'true');
  return ApiResponse.success(res, alerts, 'Official health alerts retrieved');
});

const getBookmarks = asyncHandler(async (req, res) => {
  const bookmarks = await newsService.getBookmarks(req.user.id);
  return ApiResponse.success(res, bookmarks, 'Bookmarked articles retrieved');
});

const saveBookmark = asyncHandler(async (req, res) => {
  const bookmark = await newsService.addBookmark(req.user.id, req.body);
  return ApiResponse.created(res, bookmark, 'Article bookmarked successfully');
});

const deleteBookmark = asyncHandler(async (req, res) => {
  const deleted = await newsService.removeBookmark(req.user.id, req.params.id);
  return ApiResponse.success(res, deleted, 'Bookmark removed');
});

const summarizeNewsArticle = asyncHandler(async (req, res) => {
  const result = await newsService.summarizeArticle(req.body);
  return ApiResponse.success(res, result, 'AI news summary generated');
});

const router = Router();

router.get('/categories', authenticateToken, authorizeRoles(...NEWS_ROLES), getCategories);
router.get('/alerts', authenticateToken, authorizeRoles(...NEWS_ROLES), getAlerts);
router.get('/bookmarks', authenticateToken, authorizeRoles(...NEWS_ROLES), getBookmarks);
router.post(
  '/bookmarks',
  authenticateToken,
  authorizeRoles(...NEWS_ROLES),
  validate(bookmarkSchema),
  saveBookmark
);
router.delete('/bookmarks/:id', authenticateToken, authorizeRoles(...NEWS_ROLES), deleteBookmark);
router.post(
  '/ai-summary',
  authenticateToken,
  authorizeRoles(...NEWS_ROLES),
  validate(aiSummarySchema),
  summarizeNewsArticle
);
router.get(
  '/',
  authenticateToken,
  authorizeRoles(...NEWS_ROLES),
  validate(listNewsSchema, 'query'),
  getNewsFeed
);

export default router;
