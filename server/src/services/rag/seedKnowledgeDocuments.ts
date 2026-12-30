import type { Db } from 'mongodb';
import { COLLECTIONS } from '../../models/types.ts';
import { GEMINI_EMBEDDING_MODEL } from './embeddingService.ts';

export interface SeedDocDef {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  category: 'Syllabus' | 'Handbook' | 'Circular' | 'Policy' | 'Academic Calendar';
  courseCode?: 'BCA' | 'BBA' | 'MCA' | 'ALL';
  semesterNumber?: 1 | 2 | 3 | 4 | 5 | 6;
  subjectCode?: string;
  chunks: Array<{
    pageNumber?: number;
    sectionTitle?: string;
    chunkText: string;
  }>;
}

export const SEED_KNOWLEDGE_DOCUMENTS: SeedDocDef[] = [
  {
    id: 'doc_seed_bca_java',
    title: 'BCA Semester 1 - Java Programming Syllabus',
    fileName: 'BCA_Sem1_Java_Syllabus.pdf',
    mimeType: 'application/pdf',
    category: 'Syllabus',
    courseCode: 'BCA',
    semesterNumber: 1,
    subjectCode: 'BCA101 - Programming with Java',
    chunks: [
      {
        pageNumber: 1,
        sectionTitle: 'Course Overview & Objectives',
        chunkText:
          'Course Code: BCA101. Title: Programming with Java. Total Credits: 4. Course Objectives: To introduce object-oriented programming concepts, Java syntax, class hierarchies, exception handling, and multi-threaded programming for modern software development.',
      },
      {
        pageNumber: 2,
        sectionTitle: 'Unit 1: Object-Oriented Paradigm & Classes',
        chunkText:
          'Unit 1: Principles of OOP. Classes and Objects. Encapsulation, abstraction, data hiding. Defining classes, fields, methods, constructors, constructor overloading. "this" keyword, garbage collection, and finalize method. Static variables and static methods.',
      },
      {
        pageNumber: 3,
        sectionTitle: 'Unit 2: Inheritance & Polymorphism',
        chunkText:
          'Unit 2: Inheritance basics: Single, multilevel, and hierarchical inheritance. Method overriding and dynamic method dispatch. Using "super" for constructor calls and member access. "final" keyword with variables, methods, and classes. Abstract classes and methods. Interfaces: defining, implementing, and multiple inheritance through interfaces.',
      },
      {
        pageNumber: 4,
        sectionTitle: 'Unit 3: Exception Handling & Packages',
        chunkText:
          'Unit 3: Fundamentals of Exception Handling. Exception types: Checked vs Unchecked exceptions. Using try, catch, throw, throws, and finally blocks. Built-in exceptions and creating custom user-defined exception classes. Packages: creating and importing user packages, access protection.',
      },
      {
        pageNumber: 5,
        sectionTitle: 'Prescribed Textbooks & Evaluation',
        chunkText:
          'Prescribed Textbooks: 1. E. Balagurusamy, "Programming with Java: A Primer", 6th Edition, McGraw Hill. 2. Herbert Schildt, "Java: The Complete Reference", 11th Edition, Oracle Press. Evaluation Scheme: Internal Continuous Assessment: 30 marks (2 Internal Tests, 1 Assignment, 1 Seminar). Semester End University Examination: 70 marks (3 hours duration, minimum passing mark: 28/70 in theory, 40% aggregate).',
      },
    ],
  },
  {
    id: 'doc_seed_handbook_2026',
    title: 'Campus Student Academic Handbook & Regulations 2026-2027',
    fileName: 'Campus_Academic_Handbook_2026.pdf',
    mimeType: 'application/pdf',
    category: 'Handbook',
    courseCode: 'ALL',
    chunks: [
      {
        pageNumber: 1,
        sectionTitle: 'Section 1.1: Academic Calendar & Working Days',
        chunkText:
          'Section 1.1: Academic Schedule: Each academic semester consists of a minimum of 90 working days (450 instructional hours), excluding semester end examinations and valuation periods. Working hours are from 9:00 AM to 4:30 PM, Monday through Friday, with second and fourth Saturdays observed as holidays.',
      },
      {
        pageNumber: 2,
        sectionTitle: 'Section 2.3: Attendance Requirements & Condonation',
        chunkText:
          'Section 2.3: Attendance Rules: A student shall maintain a minimum of 75% attendance in each registered subject (theory and practical separately) to be eligible to appear for the Semester End Examination. Students with attendance between 65% and 74.9% due to medical reasons or official university representations may apply for condonation of attendance with supporting medical certificates, subject to the approval of the Academic Council and payment of condonation fee. Students with less than 65% attendance are strictly detained and must re-register for the course.',
      },
      {
        pageNumber: 3,
        sectionTitle: 'Section 3.2: Grading System & CGPA Scale',
        chunkText:
          'Section 3.2: The university follows a 10-point Letter Grading Scale: Outstanding (O): 90-100% (Grade Point 10); Excellent (A+): 80-89% (Grade Point 9); Very Good (A): 70-79% (Grade Point 8); Good (B+): 60-69% (Grade Point 7); Above Average (B): 55-59% (Grade Point 6); Average (C): 50-54% (Grade Point 5); Pass (P): 40-49% (Grade Point 4); Fail (F): Below 40% (Grade Point 0). Minimum aggregate passing score is 40% in each subject.',
      },
      {
        pageNumber: 4,
        sectionTitle: 'Section 4.5: Central Library Rules & Borrowing Policy',
        chunkText:
          'Section 4.5: Library Borrowing Entitlements: Undergraduate students (BCA, BBA) may borrow up to 3 books simultaneously for a loan period of 14 days. Postgraduate students (MCA) may borrow up to 5 books for 21 days. Books may be renewed once if there is no pending reservation. An overdue fine of Rs. 2.00 per day per book will be charged after the due date. Reference books, journals, and project dissertations are for reference use inside the library only and cannot be issued.',
      },
      {
        pageNumber: 5,
        sectionTitle: 'Section 5.1: Zero Tolerance Anti-Ragging Policy',
        chunkText:
          'Section 5.1: Ragging in any form is totally prohibited within the college premises, campus hostels, and transport buses as per Supreme Court of India directives and UGC Regulations 2009. Any student found guilty of ragging will be immediately suspended, face police FIR, and may be expelled from the institution. National Anti-Ragging Toll-Free Helpline: 1800-180-5522. Campus Proctorial Board: admin-safety@campusgenie.edu.',
      },
    ],
  },
  {
    id: 'doc_seed_mca_ds',
    title: 'MCA Semester 1 - Advanced Data Structures Curriculum',
    fileName: 'MCA_Sem1_Data_Structures.pdf',
    mimeType: 'application/pdf',
    category: 'Syllabus',
    courseCode: 'MCA',
    semesterNumber: 1,
    subjectCode: 'MCA102 - Advanced Data Structures',
    chunks: [
      {
        pageNumber: 1,
        sectionTitle: 'Course Overview - MCA102',
        chunkText:
          'Course Code: MCA102. Course Title: Advanced Data Structures & Algorithms. Credits: 4. Prerequisites: Basic C/C++ programming. Core objectives: Analyze algorithmic complexity, implement abstract data types, balanced trees, and graph algorithms.',
      },
      {
        pageNumber: 2,
        sectionTitle: 'Unit 1: Linear Abstract Data Types',
        chunkText:
          'Unit 1: Stacks, queues, circular queues, double-ended queues (deque). Singly linked lists, doubly linked lists, circular linked lists. Applications of stacks: infix to postfix conversion, evaluation of postfix expressions, recursion call stack management.',
      },
      {
        pageNumber: 3,
        sectionTitle: 'Unit 2: Trees and Balanced Search Trees',
        chunkText:
          'Unit 2: Binary Trees, Binary Search Tree (BST) operations: insertion, deletion, traversals (inorder, preorder, postorder). Balanced trees: AVL tree rotations and height balancing, Red-Black trees, B-Trees and B+ Trees for database indexing. Heaps: Min-heap, max-heap, and priority queues.',
      },
      {
        pageNumber: 4,
        sectionTitle: 'Unit 3: Graph Algorithms & Hash Tables',
        chunkText:
          'Unit 3: Graph representations (Adjacency Matrix, Adjacency List). Graph traversals: Breadth-First Search (BFS) and Depth-First Search (DFS). Minimum Spanning Trees: Prim\'s and Kruskal\'s algorithms. Shortest path: Dijkstra\'s algorithm. Hash tables: hash functions, collision resolution using chaining and open addressing (linear probing, quadratic probing, double hashing).',
      },
    ],
  },
  {
    id: 'doc_seed_bba_mgmt',
    title: 'BBA Semester 2 - Principles of Management Circular',
    fileName: 'BBA_Sem2_Management_Circular.pdf',
    mimeType: 'application/pdf',
    category: 'Circular',
    courseCode: 'BBA',
    semesterNumber: 2,
    subjectCode: 'BBA201 - Principles of Management',
    chunks: [
      {
        pageNumber: 1,
        sectionTitle: 'Course Code: BBA201',
        chunkText:
          'Course Code: BBA201. Subject: Principles of Management & Organizational Behavior. Credits: 4. Aim: To provide students with foundational concepts of modern organizational management and managerial decision-making.',
      },
      {
        pageNumber: 2,
        sectionTitle: 'Unit 1: Management Functions & Planning',
        chunkText:
          'Unit 1: Definition of Management, managerial roles by Mintzberg, levels of management. Planning: types of plans, strategic vs operational planning, MBO (Management by Objectives), SWOT analysis, decision-making process under certainty and uncertainty.',
      },
      {
        pageNumber: 3,
        sectionTitle: 'Unit 2: Organizing & Staffing',
        chunkText:
          'Unit 2: Organizational structure: functional, divisional, matrix, and network structures. Span of control, centralization vs decentralization, delegation of authority. Staffing: recruitment, selection process, training methods, performance appraisal.',
      },
    ],
  },
];

let seeded = false;

export async function ensureKnowledgeBaseSeeded(
  db: Db | null,
  memoryDocs: Map<string, any>,
  memoryChunks: Map<string, any[]>,
): Promise<void> {
  if (seeded) {
    return;
  }
  seeded = true;

  const now = new Date();

  if (db) {
    try {
      const existingCount = await db.collection(COLLECTIONS.documents).countDocuments();
      if (existingCount === 0) {
        for (const def of SEED_KNOWLEDGE_DOCUMENTS) {
          const docRecord = {
            _id: def.id,
            title: def.title,
            fileName: def.fileName,
            mimeType: def.mimeType,
            fileSizeBytes: 1024 * 45,
            storageKey: `seed_${def.id}.pdf`,
            category: def.category,
            accessScope: 'approved_campus',
            courseCode: def.courseCode,
            semesterNumber: def.semesterNumber,
            subjectCode: def.subjectCode,
            isActive: true,
            uploadedBy: 'system_curriculum_admin',
            status: 'indexed',
            chunkCount: def.chunks.length,
            version: 1,
            createdAt: now,
            updatedAt: now,
          };
          await db.collection<any>(COLLECTIONS.documents).insertOne(docRecord);

          const chunkRecords = def.chunks.map((c, idx) => ({
            _id: `chk_${def.id}_${idx}`,
            documentId: def.id,
            chunkText: c.chunkText,
            embedding: [] as number[],
            embeddingModel: GEMINI_EMBEDDING_MODEL,
            pageNumber: c.pageNumber,
            sectionTitle: c.sectionTitle,
            chunkIndex: idx,
          }));
          await db.collection<any>(COLLECTIONS.documentChunks).insertMany(chunkRecords);
        }
      }
    } catch (e) {
      console.warn('[seedKnowledge] MongoDB seed error, falling back to memory:', e);
    }
  }

  if (memoryDocs.size === 0) {
    for (const def of SEED_KNOWLEDGE_DOCUMENTS) {
      const docRecord = {
        _id: def.id,
        title: def.title,
        fileName: def.fileName,
        mimeType: def.mimeType,
        fileSizeBytes: 1024 * 45,
        storageKey: `seed_${def.id}.pdf`,
        category: def.category,
        accessScope: 'approved_campus',
        courseCode: def.courseCode,
        semesterNumber: def.semesterNumber,
        subjectCode: def.subjectCode,
        isActive: true,
        uploadedBy: 'system_curriculum_admin',
        status: 'indexed',
        chunkCount: def.chunks.length,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      memoryDocs.set(def.id, docRecord);

      const chunkRecords = def.chunks.map((c, idx) => ({
        _id: `chk_${def.id}_${idx}`,
        documentId: def.id,
        chunkText: c.chunkText,
        embedding: [],
        embeddingModel: GEMINI_EMBEDDING_MODEL,
        pageNumber: c.pageNumber,
        sectionTitle: c.sectionTitle,
        chunkIndex: idx,
      }));
      memoryChunks.set(def.id, chunkRecords);
    }
  }

  // Trigger non-blocking background embedding generation for seed documents
  void (async () => {
    try {
      const { getGeminiClient } = await import('../gemini/geminiClient.ts');
      const { embedTexts } = await import('./embeddingService.ts');
      if (!getGeminiClient()) {
        return;
      }
      for (const def of SEED_KNOWLEDGE_DOCUMENTS) {
        const texts = def.chunks.map((c) => `${def.title} - ${c.sectionTitle ?? ''}: ${c.chunkText}`);
        const vectors = await embedTexts(texts);
        const memChunks = memoryChunks.get(def.id);
        if (memChunks && vectors.length === memChunks.length) {
          memChunks.forEach((item, idx) => {
            if (vectors[idx]) {
              item.embedding = vectors[idx];
            }
          });
        }
        if (db) {
          for (let i = 0; i < def.chunks.length; i += 1) {
            const vec = vectors[i];
            if (vec) {
              await db.collection<any>(COLLECTIONS.documentChunks).updateOne(
                { _id: `chk_${def.id}_${i}` },
                { $set: { embedding: vec } },
              );
            }
          }
        }
      }
    } catch {
      // Quietly fall back to transparent keyword retrieval
    }
  })();
}
